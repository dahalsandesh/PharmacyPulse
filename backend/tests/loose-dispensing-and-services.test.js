import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, seedMedicineWithBatches, api } from './setup';

const require = createRequire(import.meta.url);
const Batch = require('../src/models/Batch');
const User = require('../src/models/User');
const { generateToken } = require('../src/middleware/auth');

const daysFromNow = (n) => new Date(Date.now() + n * 86400000);

describe('Nepal loose/cut tablet dispensing, clinic services & abstract feature flags', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('bills cut/loose tablets (0.3 strip = 3 tabs of Paracetamol at NPR 2 each) with exact paisa & batch math', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Paracetamol 500mg', unit: 'strip', packSize: 10, sellingPrice: 20 },
      [{ batchNumber: 'P1', expiryDate: daysFromNow(120), purchasePrice: 12, quantity: 5 }],
    );

    const res = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [{ itemType: 'medicine', medicineId: medicine._id, quantity: 0.3 }],
        paymentMethod: 'cash',
      });

    expect(res.status).toBe(201);
    expect(res.body.data.sale.totalAmount).toBe(6);
    expect(res.body.data.saleItems[0].quantity).toBe(0.3);
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(4.7);
  });

  it('bills non-inventory clinic services alongside medicines, rejects service returns, and voids cleanly', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Betadine', unit: 'bottle', sellingPrice: 120 },
      [{ batchNumber: 'B1', expiryDate: daysFromNow(120), purchasePrice: 80, quantity: 5 }],
    );

    const svcRes = await api()
      .post('/api/services')
      .set('Authorization', authHeader)
      .send({ name: 'Dressing Charge', category: 'dressing', price: 150 });
    expect(svcRes.status).toBe(201);
    const service = svcRes.body.data;

    const saleRes = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [
          { itemType: 'medicine', medicineId: medicine._id, quantity: 1 },
          { itemType: 'service', serviceId: service._id, quantity: 1 },
        ],
        paymentMethod: 'cash',
      });
    expect(saleRes.status).toBe(201);
    expect(saleRes.body.data.sale.totalAmount).toBe(270);
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(4);

    const serviceLine = saleRes.body.data.saleItems.find((i) => i.itemType === 'service');
    expect(serviceLine).toBeTruthy();

    // Cannot stock-return a clinic service charge
    const badReturn = await api()
      .post('/api/returns/sales')
      .set('Authorization', authHeader)
      .send({
        saleId: saleRes.body.data.sale._id,
        items: [{ saleItemId: serviceLine._id, quantity: 1 }],
        reason: 'Wrong click',
      });
    expect(badReturn.status).toBe(400);

    // Voiding mixed sale restores only the medicine batch and succeeds cleanly
    const voidRes = await api()
      .delete(`/api/sales/${saleRes.body.data.sale._id}`)
      .set('Authorization', authHeader)
      .send({ reason: 'Test void' });
    expect(voidRes.status).toBe(200);
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(5);
  });

  it('enforces two-level feature abstraction (SuperAdmin entitlements vs Admin UI visibility)', async () => {
    const superadmin = await User.create({
      name: 'Op',
      email: 'op@platform.np',
      password: 'Password@123',
      role: 'superadmin',
      pharmacyId: null,
    });
    const superToken = generateToken(superadmin._id);
    const { pharmacy, authHeader } = await seedTenant();

    // Default: services disabled by SuperAdmin
    const initial = await api().get('/api/branding').set('Authorization', authHeader);
    expect(initial.body.data.effectiveFeatures.services).toBe(false);

    // Pharmacy admin cannot self-enable SuperAdmin entitlements
    await api()
      .put('/api/branding')
      .set('Authorization', authHeader)
      .send({ appName: 'My Pharma', features: { enableServices: true }, uiPreferences: { showServices: true } });
    const afterSelf = await api().get('/api/branding').set('Authorization', authHeader);
    expect(afterSelf.body.data.features.enableServices).toBe(false);
    expect(afterSelf.body.data.effectiveFeatures.services).toBe(false);

    // SuperAdmin grants enableServices -> now effective true
    await api()
      .put(`/api/admin/pharmacies/${pharmacy._id}`)
      .set('Authorization', `Bearer ${superToken}`)
      .send({ features: { enableServices: true } });
    const afterGrant = await api().get('/api/branding').set('Authorization', authHeader);
    expect(afterGrant.body.data.effectiveFeatures.services).toBe(true);

    // Pharmacy admin hides services in simple mode -> effective false
    await api()
      .put('/api/branding')
      .set('Authorization', authHeader)
      .send({ appName: 'My Pharma', uiPreferences: { showServices: false } });
    const afterHide = await api().get('/api/branding').set('Authorization', authHeader);
    expect(afterHide.body.data.features.enableServices).toBe(true);
    expect(afterHide.body.data.effectiveFeatures.services).toBe(false);
  });
});
