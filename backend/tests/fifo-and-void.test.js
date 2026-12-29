import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, seedMedicineWithBatches, api } from './setup';

const require = createRequire(import.meta.url);
const Batch = require('../src/models/Batch');
const Sale = require('../src/models/Sale');
const SaleItem = require('../src/models/SaleItem');
const DailyReport = require('../src/models/DailyReport');

const daysFromNow = (n) => new Date(Date.now() + n * 86400000);

describe('FEFO/FIFO expiry safety, pricing authority, and atomic void', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('skips expired batches, deducts earliest non-expired batch first, and snapshots exact COGS', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Amoxicillin 500mg', sellingPrice: 100 },
      [
        { batchNumber: 'EXPIRED', expiryDate: daysFromNow(-5), purchasePrice: 50, quantity: 20 },
        { batchNumber: 'SOON', expiryDate: daysFromNow(30), purchasePrice: 60, quantity: 5 },
        { batchNumber: 'LATER', expiryDate: daysFromNow(180), purchasePrice: 70, quantity: 10 },
      ],
    );

    const res = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [{ medicineId: medicine._id, quantity: 8, unitPrice: 1 }], // attempted price tamper!
        paymentMethod: 'cash',
      });

    expect(res.status).toBe(201);
    const { sale, saleItems } = res.body.data;

    // Server MUST ignore tampered unitPrice=1 and charge authoritative 100 * 8 = 800
    expect(sale.totalAmount).toBe(800);
    expect(sale.billType).toBe('estimate');
    expect(sale.vatEnabled).toBe(false);
    expect(sale.taxDisclaimer.toLowerCase()).toContain('not an ird');
    expect(sale.invoiceNumber).toBe('INV-0001');

    // Expired batch untouched; SOON depleted; LATER reduced by 3
    const expiredDb = await Batch.findById(batches[0]._id);
    const soonDb = await Batch.findById(batches[1]._id);
    const laterDb = await Batch.findById(batches[2]._id);
    expect(expiredDb.quantity).toBe(20);
    expect(soonDb.quantity).toBe(0);
    expect(soonDb.status).toBe('depleted');
    expect(laterDb.quantity).toBe(7);

    // Exact per-batch COGS snapshot: 5*60 + 3*70 = 510 -> profit = 290
    const totalCOGS = saleItems.reduce((s, i) => s + i.purchasePriceSnapshot * i.quantity, 0);
    expect(totalCOGS).toBe(510);

    const report = await DailyReport.findOne({ pharmacyId: pharmacy._id });
    expect(report.totalRevenue).toBe(800);
    expect(report.totalCOGS).toBe(510);
    expect(report.grossProfit).toBe(290);
  });

  it('rejects checkout atomically when only expired stock exists (zero mutation)', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { sellingPrice: 50 },
      [{ batchNumber: 'EXP-ONLY', expiryDate: daysFromNow(-2), purchasePrice: 20, quantity: 10 }],
    );

    const res = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 1 }], paymentMethod: 'cash' });

    expect(res.status).toBe(400);
    expect(res.body.code).toBe('EXPIRED_STOCK_ONLY');
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(10);
    expect(await Sale.countDocuments({ pharmacyId: pharmacy._id })).toBe(0);
  });

  it('rolls back multi-item sale completely when the second item lacks stock', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const m1 = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Item A', sellingPrice: 10 },
      [{ batchNumber: 'A1', expiryDate: daysFromNow(90), quantity: 10 }],
    );
    const m2 = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Item B', sellingPrice: 20 },
      [{ batchNumber: 'B1', expiryDate: daysFromNow(90), quantity: 2 }],
    );

    const res = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [
          { medicineId: m1.medicine._id, quantity: 3 },
          { medicineId: m2.medicine._id, quantity: 5 },
        ],
      });

    expect(res.status).toBe(400);
    expect((await Batch.findById(m1.batches[0]._id)).quantity).toBe(10);
    expect((await Batch.findById(m2.batches[0]._id)).quantity).toBe(2);
    expect(await SaleItem.countDocuments()).toBe(0);
  });

  it('rejects discount exceeding subtotal and rejects negative discount or zero quantity', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine } = await seedMedicineWithBatches(
      pharmacy._id,
      { sellingPrice: 100 },
      [{ batchNumber: 'D1', expiryDate: daysFromNow(90), quantity: 5 }],
    );

    const badDiscount = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 1 }], discount: 150 });
    expect(badDiscount.status).toBe(400);

    const negDiscount = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 1 }], discount: -10 });
    expect(negDiscount.status).toBe(400);

    const zeroQty = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 0 }] });
    expect(zeroQty.status).toBe(400);
  });

  it('voids sale restoring depleted batch to active, reverses DailyReport, and blocks double-void', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { sellingPrice: 50 },
      [{ batchNumber: 'V1', expiryDate: daysFromNow(90), purchasePrice: 30, quantity: 4 }],
    );

    const created = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 4 }], paymentMethod: 'cash' });

    const saleId = created.body.data.sale._id;
    expect((await Batch.findById(batches[0]._id)).status).toBe('depleted');

    const voidRes = await api()
      .delete(`/api/sales/${saleId}`)
      .set('Authorization', authHeader)
      .send({ reason: 'Wrong prescription' });
    expect(voidRes.status).toBe(200);

    const restored = await Batch.findById(batches[0]._id);
    expect(restored.quantity).toBe(4);
    expect(restored.status).toBe('active');

    const report = await DailyReport.findOne({ pharmacyId: pharmacy._id });
    expect(report.totalRevenue).toBe(0);
    expect(report.totalSales).toBe(0);

    const doubleVoid = await api()
      .delete(`/api/sales/${saleId}`)
      .set('Authorization', authHeader)
      .send({ reason: 'Again' });
    expect(doubleVoid.status).toBe(400);
    expect(doubleVoid.body.code).toBe('ALREADY_VOIDED');
  });

  it('issues sequential per-pharmacy invoice numbers without collisions', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine } = await seedMedicineWithBatches(
      pharmacy._id,
      { sellingPrice: 10 },
      [{ batchNumber: 'SEQ', expiryDate: daysFromNow(90), quantity: 20 }],
    );

    const r1 = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 1 }] });
    const r2 = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 1 }] });

    expect(r1.body.data.sale.invoiceNumber).toBe('INV-0001');
    expect(r2.body.data.sale.invoiceNumber).toBe('INV-0002');
  });
});
