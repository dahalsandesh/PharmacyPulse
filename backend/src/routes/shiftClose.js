const express = require('express');
const router = express.Router();
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
dayjs.extend(utc);
dayjs.extend(timezone);

const Sale = require('../models/Sale');
const SalesReturn = require('../models/SalesReturn');
const ShiftClose = require('../models/ShiftClose');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');
const { toPaisa, fromPaisa } = require('../utils/money');

const NEPAL_TZ = 'Asia/Kathmandu';
router.use(authenticate, checkSubscription);

async function computeDaySummary(pharmacyId, dateKey) {
  const start = dayjs.tz(dateKey, NEPAL_TZ).startOf('day').toDate();
  const end = dayjs.tz(dateKey, NEPAL_TZ).endOf('day').toDate();

  const [sales, returns] = await Promise.all([
    Sale.find({ pharmacyId, saleDate: { $gte: start, $lte: end } }).lean(),
    SalesReturn.find({ pharmacyId, returnDate: { $gte: start, $lte: end } }).lean(),
  ]);

  const activeSales = sales.filter((s) => !s.isVoided);
  const voidedCount = sales.length - activeSales.length;

  let cashPaisa = 0;
  let esewaPaisa = 0;
  let khaltiPaisa = 0;
  let qrPaisa = 0;
  let cardPaisa = 0;
  let creditPaisa = 0;
  let totalSalesPaisa = 0;
  let discountsPaisa = 0;

  for (const s of activeSales) {
    totalSalesPaisa += toPaisa(s.totalAmount || 0);
    discountsPaisa += toPaisa(s.discount || 0);
    if (s.paymentMethod === 'split') {
      cashPaisa += toPaisa(s.cashAmount || 0);
      qrPaisa += toPaisa(s.digitalAmount || 0);
      creditPaisa += toPaisa(s.creditAmount || 0);
    } else if (s.paymentMethod === 'cash') {
      cashPaisa += toPaisa(s.totalAmount || 0);
    } else if (s.paymentMethod === 'esewa') {
      esewaPaisa += toPaisa(s.totalAmount || 0);
    } else if (s.paymentMethod === 'khalti') {
      khaltiPaisa += toPaisa(s.totalAmount || 0);
    } else if (s.paymentMethod === 'qr') {
      qrPaisa += toPaisa(s.totalAmount || 0);
    } else if (s.paymentMethod === 'card') {
      cardPaisa += toPaisa(s.totalAmount || 0);
    } else if (s.paymentMethod === 'credit') {
      creditPaisa += toPaisa(s.totalAmount || 0);
    }
  }

  const returnsPaisa = returns.reduce((sum, r) => sum + toPaisa(r.totalRefund || 0), 0);

  return {
    dateKey,
    salesCount: activeSales.length,
    voidedCount,
    totalSalesAmount: fromPaisa(totalSalesPaisa),
    totalDiscounts: fromPaisa(discountsPaisa),
    totalReturns: fromPaisa(returnsPaisa),
    expectedCashFromSales: fromPaisa(cashPaisa - returnsPaisa),
    breakdown: {
      cash: fromPaisa(cashPaisa),
      esewa: fromPaisa(esewaPaisa),
      khalti: fromPaisa(khaltiPaisa),
      qr: fromPaisa(qrPaisa),
      card: fromPaisa(cardPaisa),
      credit: fromPaisa(creditPaisa),
    },
  };
}

// GET /api/shift-close/preview?date=YYYY-MM-DD
router.get('/preview', async (req, res, next) => {
  try {
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date || ''))
      ? String(req.query.date)
      : dayjs().tz(NEPAL_TZ).format('YYYY-MM-DD');
    const summary = await computeDaySummary(req.user.pharmacyId, dateKey);
    res.json({ success: true, data: summary });
  } catch (err) {
    next(err);
  }
});

// POST /api/shift-close — Record physical cash count & handover discrepancy
router.post('/', async (req, res, next) => {
  try {
    const {
      dateKey: rawDate,
      shiftLabel = 'Full Day',
      openingCash = 0,
      countedCash,
      notes = '',
    } = req.body || {};

    const numCounted = Number(countedCash);
    if (!Number.isFinite(numCounted) || numCounted < 0) {
      return res.status(400).json({ success: false, message: 'Valid counted cash amount is required.' });
    }
    const numOpening = Math.max(0, Number(openingCash) || 0);
    const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(String(rawDate || ''))
      ? String(rawDate)
      : dayjs().tz(NEPAL_TZ).format('YYYY-MM-DD');

    const summary = await computeDaySummary(req.user.pharmacyId, dateKey);
    const expectedCash = fromPaisa(toPaisa(numOpening) + toPaisa(summary.expectedCashFromSales));
    const discrepancy = fromPaisa(toPaisa(numCounted) - toPaisa(expectedCash));

    const record = await ShiftClose.create({
      pharmacyId: req.user.pharmacyId,
      closedBy: req.user._id,
      dateKey,
      shiftLabel: String(shiftLabel || 'Full Day').trim().slice(0, 40),
      openingCash: numOpening,
      expectedCash,
      countedCash: numCounted,
      discrepancy,
      salesCount: summary.salesCount,
      voidedCount: summary.voidedCount,
      totalSalesAmount: summary.totalSalesAmount,
      totalDiscounts: summary.totalDiscounts,
      totalReturns: summary.totalReturns,
      breakdown: summary.breakdown,
      notes: String(notes || '').trim().slice(0, 300),
    });

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
});

// GET /api/shift-close — History for Admin & Manager
router.get('/', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const records = await ShiftClose.find({ pharmacyId: req.user.pharmacyId })
      .populate('closedBy', 'name role')
      .sort({ dateKey: -1, createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
