import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, seedMedicineWithBatches, api } from './setup';

const require = createRequire(import.meta.url);
const Pharmacy = require('../src/models/Pharmacy');
const Supplier = require('../src/models/Supplier');
const User = require('../src/models/User');
const { generateToken } = require('../src/middleware/auth');
const { csvCell } = require('../src/routes/export');

const daysFromNow = (n) => new Date(Date.now() + n * 86400000);

describe('Nepal pharmacy completeness: 10+1 bonus, supplier payable, Z-report, DDA register & CSV export', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('handles 10+1 bonus stock, effective unit cost, MRP cap, and supplier credit payable settlement', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine } = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Amoxicillin 500mg', unit: 'strip', sellingPrice: 120 },
      [],
    );
    const sup = await Supplier.create({ pharmacyId: pharmacy._id, name: 'Valley Pharma Distributors' });

    // Reject selling price > printed MRP
    const badMrp = await api()
      .post('/api/stock')
      .set('Authorization', authHeader)
      .send({
        medicineId: medicine._id,
        batchNumber: 'MRPTEST',
        expiryDate: '12/2028',
        quantity: 10,
        purchasePrice: 80,
        sellingPrice: 150,
        mrp: 120,
      });
    expect(badMrp.status).toBe(400);

    // 10 paid @ Rs.100 + 1 free bonus, 10% trade disc => invoice Rs.900, stock 11, eff cost Rs.81.82
    const okStock = await api()
      .post('/api/stock')
      .set('Authorization', authHeader)
      .send({
        medicineId: medicine._id,
        supplierId: sup._id,
        batchNumber: 'AMX-101',
        expiryDate: '12/2028',
        quantity: 10,
        bonusQuantity: 1,
        purchasePrice: 100,
        tradeDiscountPct: 10,
        mrp: 130,
        purchasePaymentType: 'credit',
        supplierInvoiceNo: 'DIST-55',
      });
    expect(okStock.status).toBe(201);
    expect(okStock.body.data.quantity).toBe(11);
    expect(okStock.body.data.purchasePrice).toBe(81.82);
    expect((await Supplier.findById(sup._id)).payableBalance).toBe(900);

    // Pay Rs.500 toward distributor payable -> Rs.400 remaining
    const payRes = await api()
      .post(`/api/suppliers/${sup._id}/pay`)
      .set('Authorization', authHeader)
      .send({ amount: 500, paymentMethod: 'bank' });
    expect(payRes.status).toBe(201);
    expect(payRes.body.data.supplier.payableBalance).toBe(400);

    const ledgerRes = await api()
      .get(`/api/suppliers/${sup._id}/ledger`)
      .set('Authorization', authHeader);
    expect(ledgerRes.body.data.entries).toHaveLength(2);
  });

  it('computes Day-End Shift Close Z-Report breakdown and exact cash short/over variance', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine } = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Cetirizine 10mg', unit: 'strip', sellingPrice: 100 },
      [{ batchNumber: 'C1', expiryDate: daysFromNow(120), purchasePrice: 50, quantity: 20 }],
    );

    // Rs.200 cash sale + Rs.100 eSewa sale + Rs.100 Khalti sale
    await api().post('/api/sales').set('Authorization', authHeader).send({ items: [{ medicineId: medicine._id, quantity: 2 }], paymentMethod: 'cash' });
    await api().post('/api/sales').set('Authorization', authHeader).send({ items: [{ medicineId: medicine._id, quantity: 1 }], paymentMethod: 'esewa' });
    await api().post('/api/sales').set('Authorization', authHeader).send({ items: [{ medicineId: medicine._id, quantity: 1 }], paymentMethod: 'khalti' });

    const preview = await api().get('/api/shift-close/preview').set('Authorization', authHeader);
    expect(preview.status).toBe(200);
    expect(preview.body.data.breakdown.cash).toBe(200);
    expect(preview.body.data.breakdown.esewa).toBe(100);
    expect(preview.body.data.breakdown.khalti).toBe(100);
    expect(preview.body.data.totalSalesAmount).toBe(400);

    // Opening Rs.500 + Cash Rs.200 = Expected Rs.700; counted Rs.680 => Short -20
    const closeRes = await api()
      .post('/api/shift-close')
      .set('Authorization', authHeader)
      .send({ openingCash: 500, countedCash: 680, shiftLabel: 'Morning' });
    expect(closeRes.status).toBe(201);
    expect(closeRes.body.data.expectedCash).toBe(700);
    expect(closeRes.body.data.discrepancy).toBe(-20);
  });

  it('gates DDA Prescription Register behind feature flag and protects CSV export with RBAC + injection escaping', async () => {
    const { pharmacy, authHeader } = await seedTenant({ name: 'DDA Pharma', email: 'dda@test.np' });
    const other = await seedTenant({ name: 'Other Pharma', email: 'other@test.np' });

    // Blocked when disabled
    expect((await api().get('/api/prescriptions').set('Authorization', authHeader)).status).toBe(403);

    // Enable DDA register
    await Pharmacy.findByIdAndUpdate(pharmacy._id, { 'features.enableDdaRegister': true });

    const created = await api()
      .post('/api/prescriptions')
      .set('Authorization', authHeader)
      .send({
        medicineName: 'Azithromycin 500mg',
        batchNumber: 'AZ1',
        schedule: 'antibiotic',
        quantityDispensed: 5,
        patientName: 'Sita Sharma',
        doctorName: 'Dr. Ramesh K.',
        nmcNumber: '12345',
      });
    expect(created.status).toBe(201);

    // Other tenant stays isolated (cannot access)
    await Pharmacy.findByIdAndUpdate(other.pharmacy._id, { 'features.enableDdaRegister': true });
    expect((await api().get('/api/prescriptions').set('Authorization', other.authHeader)).body.data).toHaveLength(0);

    // CSV formula-injection neutralization
    expect(csvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(csvCell('Normal, "Text"')).toBe('"Normal, ""Text"""');

    // Staff blocked from CSV export (403); Admin allowed (200)
    const staff = await User.create({ name: 'Staff', email: 's@dda.np', password: 'password123', role: 'staff', pharmacyId: pharmacy._id });
    const staffHdr = `Bearer ${generateToken(staff._id)}`;
    expect((await api().get('/api/export/prescriptions').set('Authorization', staffHdr)).status).toBe(403);

    const exportRes = await api().get('/api/export/prescriptions').set('Authorization', authHeader);
    expect(exportRes.status).toBe(200);
    expect(exportRes.text).toContain('Azithromycin 500mg');
    expect(exportRes.text).toContain('Sita Sharma');
  });
});
