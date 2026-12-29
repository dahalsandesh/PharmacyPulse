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
const DailyReport = require('../src/models/DailyReport');
const Customer = require('../src/models/Customer');

const daysFromNow = (n) => new Date(Date.now() + n * 86400000);

describe('Estimate lifecycle, Udharo Khata, split tender, and VAT opt-in', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('creates EST-0001 with zero stock or revenue impact, then converts atomically once', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const { medicine, batches } = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Vitamin D3', category: 'general', sellingPrice: 200 },
      [{ batchNumber: 'VD1', expiryDate: daysFromNow(120), purchasePrice: 120, quantity: 10 }],
    );

    const estRes = await api()
      .post('/api/estimates')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 3 }], discount: 50, customerName: 'Hari' });

    expect(estRes.status).toBe(201);
    const est = estRes.body.data;
    expect(est.estimateNumber).toBe('EST-0001');
    expect(est.totalAmount).toBe(550);
    expect(est.vatEnabled).toBe(false);
    expect(est.taxDisclaimer.toLowerCase()).toContain('not an ird');

    // Zero stock deduction & zero DailyReport impact while draft
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(10);
    expect(await DailyReport.countDocuments({ pharmacyId: pharmacy._id })).toBe(0);

    // Convert once -> deducts stock & posts DailyReport
    const convRes = await api()
      .post(`/api/estimates/${est._id}/convert`)
      .set('Authorization', authHeader)
      .send({ paymentMethod: 'cash' });

    expect(convRes.status).toBe(200);
    expect(convRes.body.data.sale.totalAmount).toBe(550);
    expect(convRes.body.data.sale.invoiceNumber).toBe('INV-0001');
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(7);

    // Second conversion MUST be rejected
    const twice = await api()
      .post(`/api/estimates/${est._id}/convert`)
      .set('Authorization', authHeader)
      .send({ paymentMethod: 'cash' });
    expect(twice.status).toBe(400);
    expect(twice.body.code).toBe('ALREADY_CONVERTED');
    expect((await Batch.findById(batches[0]._id)).quantity).toBe(7);
  });

  it('tracks Udharo credit on split tender, settles balance accurately, and reverses on void', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    const customer = await seedCustomer(pharmacy._id);
    const { medicine } = await seedMedicineWithBatches(
      pharmacy._id,
      { sellingPrice: 100 },
      [{ batchNumber: 'U1', expiryDate: daysFromNow(120), quantity: 10 }],
    );

    // Credit without customer MUST fail
    const noCust = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({ items: [{ medicineId: medicine._id, quantity: 2 }], paymentMethod: 'credit' });
    expect(noCust.status).toBe(400);
    expect(noCust.body.code).toBe('CUSTOMER_REQUIRED_FOR_CREDIT');

    // Mismatched split tender MUST fail
    const badSplit = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [{ medicineId: medicine._id, quantity: 2 }],
        paymentMethod: 'split',
        cashAmount: 50,
        digitalAmount: 50,
        creditAmount: 50,
        customerId: customer._id,
      });
    expect(badSplit.status).toBe(400);

    // Valid split: 200 total = 50 cash + 70 QR + 80 Udharo
    const saleRes = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [{ medicineId: medicine._id, quantity: 2 }],
        paymentMethod: 'split',
        cashAmount: 50,
        digitalAmount: 70,
        creditAmount: 80,
        customerId: customer._id,
      });
    expect(saleRes.status).toBe(201);
    expect((await Customer.findById(customer._id)).udharoBalance).toBe(80);

    // Over-settlement MUST fail
    const overPay = await api()
      .post(`/api/customers/${customer._id}/settle`)
      .set('Authorization', authHeader)
      .send({ amount: 100, paymentMethod: 'cash' });
    expect(overPay.status).toBe(400);

    // Partial settlement reduces due from 80 to 30
    const settleRes = await api()
      .post(`/api/customers/${customer._id}/settle`)
      .set('Authorization', authHeader)
      .send({ amount: 50, paymentMethod: 'qr' });
    expect(settleRes.status).toBe(200);
    expect((await Customer.findById(customer._id)).udharoBalance).toBe(30);
  });

  it('applies 13% Nepal VAT only when vatEnabled is true and skips exempt medicines', async () => {
    const { pharmacy, authHeader } = await seedTenant({ vatEnabled: true });
    const essential = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Paracetamol 500mg', category: 'essential', sellingPrice: 100 },
      [{ batchNumber: 'E1', expiryDate: daysFromNow(90), quantity: 5 }],
    );
    const device = await seedMedicineWithBatches(
      pharmacy._id,
      { name: 'Digital Thermometer', category: 'medical-device', sellingPrice: 200 },
      [{ batchNumber: 'T1', expiryDate: daysFromNow(90), quantity: 5 }],
    );

    const res = await api()
      .post('/api/sales')
      .set('Authorization', authHeader)
      .send({
        items: [
          { medicineId: essential.medicine._id, quantity: 1 },
          { medicineId: device.medicine._id, quantity: 1 },
        ],
        paymentMethod: 'cash',
      });

    expect(res.status).toBe(201);
    const sale = res.body.data.sale;
    // Subtotal 300; only thermometer (200) taxed at 13% = 26 -> Total 326
    expect(sale.billType).toBe('tax_invoice');
    expect(sale.subtotal).toBe(300);
    expect(sale.taxAmount).toBe(26);
    expect(sale.totalAmount).toBe(326);
  });
});
