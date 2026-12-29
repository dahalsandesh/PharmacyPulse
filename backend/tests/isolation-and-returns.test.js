import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import {
  startTestDb,
  stopTestDb,
  clearTestDb,
  seedTenant,
  seedMedicineWithBatches,
  seedCustomer,
  api,
} from './setup';

const require = createRequire(import.meta.url);
const Batch = require('../src/models/Batch');

const daysFromNow = (n) => new Date(Date.now() + n * 86400000);

describe('Multi-tenant isolation, RBAC, and partial sales return caps', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('prevents Pharmacy B from accessing or modifying Pharmacy A medicines, sales, estimates, or returns', async () => {
    const tenantA = await seedTenant({ name: 'Pharmacy A', email: 'a@test.np' });
    const tenantB = await seedTenant({ name: 'Pharmacy B', email: 'b@test.np' });

    const { medicine } = await seedMedicineWithBatches(
      tenantA.pharmacy._id,
      { name: 'Secret Med A', barcode: '111222333', sellingPrice: 80 },
      [{ batchNumber: 'A1', expiryDate: daysFromNow(90), quantity: 10 }],
    );
    const saleA = await api()
      .post('/api/sales')
      .set('Authorization', tenantA.authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 2 }], paymentMethod: 'cash' });
    const saleAId = saleA.body.data.sale._id;
    const saleItemAId = saleA.body.data.saleItems[0]._id;

    const estA = await api()
      .post('/api/estimates')
      .set('Authorization', tenantA.authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 1 }] });

    const custA = await seedCustomer(tenantA.pharmacy._id, { udharoBalance: 500 });

    // Pharmacy B MUST get 404 on every cross-tenant lookup/mutation
    expect((await api().get(`/api/medicines/${medicine._id}`).set('Authorization', tenantB.authHeader)).status).toBe(404);
    expect((await api().get(`/api/sales/${saleAId}`).set('Authorization', tenantB.authHeader)).status).toBe(404);
    expect((await api().get(`/api/estimates/${estA.body.data._id}`).set('Authorization', tenantB.authHeader)).status).toBe(404);
    expect((await api().post(`/api/estimates/${estA.body.data._id}/convert`).set('Authorization', tenantB.authHeader)).status).toBe(404);
    expect((await api().post(`/api/customers/${custA._id}/settle`).set('Authorization', tenantB.authHeader).send({ amount: 100 })).status).toBe(404);
    expect(
      (
        await api()
          .post('/api/returns/sales')
          .set('Authorization', tenantB.authHeader)
          .send({ saleId: saleAId, items: [{ saleItemId: saleItemAId, quantity: 1 }], reason: 'spoof' })
      ).status,
    ).toBe(404);

    // Barcode lookup is also tenant-scoped
    const lookupB = await api()
      .get('/api/medicines/lookup?barcode=111222333')
      .set('Authorization', tenantB.authHeader);
    expect(lookupB.body.data.found).toBe(false);
  });

  it('prevents returning more than sold across multiple partial returns', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { sellingPrice: 50 },
      [{ batchNumber: 'R1', expiryDate: daysFromNow(90), purchasePrice: 30, quantity: 10 }],
    );

    const saleRes = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 5 }], paymentMethod: 'cash' });

    const saleId = saleRes.body.data.sale._id;
    const saleItemId = saleRes.body.data.saleItems[0]._id;

    // First partial return of 3 succeeds
    const ret1 = await api()
      .post('/api/returns/sales')
      .set('Authorization', authHeader)
      .send({ saleId, items: [{ saleItemId, quantity: 3 }], reason: 'Extra strips' });
    expect(ret1.status).toBe(201);
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(8);

    // Second return of 3 MUST fail (only 2 remaining returnable)
    const ret2 = await api()
      .post('/api/returns/sales')
      .set('Authorization', authHeader)
      .send({ saleId, items: [{ saleItemId, quantity: 3 }], reason: 'Double return attempt' });
    expect(ret2.status).toBe(400);
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(8);

    // Returning exact remaining 2 succeeds
    const ret3 = await api()
      .post('/api/returns/sales')
      .set('Authorization', authHeader)
      .send({ saleId, items: [{ saleItemId, quantity: 2 }], reason: 'Final return' });
    expect(ret3.status).toBe(201);
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(10);
  });

  it('enforces auth (401) and staff RBAC on branding updates (403)', async () => {
    const staff = await seedTenant({ email: 'staff@test.np', role: 'staff' });

    expect((await api().get('/api/medicines')).status).toBe(401);
    expect(
      (
        await api()
          .put('/api/branding')
          .set('Authorization', staff.authHeader)
          .send({ appName: 'Hacked Name' })
      ).status,
    ).toBe(403);
  });
});
