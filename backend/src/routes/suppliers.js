const express = require('express');
const router = express.Router();
const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { toPaisa, fromPaisa } = require('../utils/money');

router.use(authenticate, checkSubscription);

// GET /api/suppliers
router.get('/', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const suppliers = await Supplier.find({ pharmacyId }).sort({ name: 1 });
    res.json({ success: true, data: suppliers });
  } catch (err) {
    next(err);
  }
});

// POST /api/suppliers
router.post('/', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const payload = { ...req.body };
    delete payload.payableBalance;
    const supplier = await Supplier.create({ ...payload, pharmacyId });
    res.status(201).json({ success: true, data: supplier });
  } catch (err) {
    next(err);
  }
});

// PUT /api/suppliers/:id
router.put('/:id', async (req, res, next) => {
  try {
    delete req.body.pharmacyId;
    delete req.body.payableBalance;
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: req.user.pharmacyId },
      req.body,
      { returnDocument: 'after', runValidators: true }
    );
    if (!supplier) {
      return res.status(404).json({ success: false, message: 'Supplier not found' });
    }
    res.json({ success: true, data: supplier });
  } catch (err) {
    next(err);
  }
});

// GET /api/suppliers/:id/ledger
router.get('/:id/ledger', async (req, res, next) => {
  try {
    const supplier = await Supplier.findOne({ _id: req.params.id, pharmacyId: req.user.pharmacyId }).lean();
    if (!supplier) return res.status(404).json({ success: false, message: 'Supplier not found' });
    const entries = await SupplierLedger.find({ pharmacyId: req.user.pharmacyId, supplierId: supplier._id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ success: true, data: { supplier, entries } });
  } catch (err) {
    next(err);
  }
});

// POST /api/suppliers/:id/pay — Settle payable balance to distributor/stockist
router.post('/:id/pay', async (req, res, next) => {
  try {
    const { amount, paymentMethod = 'bank', reference = '', notes = '' } = req.body || {};
    const numAmount = fromPaisa(toPaisa(amount));
    if (!(numAmount > 0)) {
      return res.status(400).json({ success: false, message: 'Valid positive payment amount is required.' });
    }

    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: req.user.pharmacyId },
      { $inc: { payableBalance: -numAmount } },
      { returnDocument: 'after' },
    );
    if (!supplier) return res.status(404).json({ success: false, message: 'Supplier not found' });

    const entry = await SupplierLedger.create({
      pharmacyId: req.user.pharmacyId,
      supplierId: supplier._id,
      entryType: 'payment',
      amount: -numAmount,
      balanceAfter: supplier.payableBalance,
      paymentMethod: String(paymentMethod || 'bank'),
      reference: String(reference || '').trim().slice(0, 80),
      notes: String(notes || 'Supplier payment').trim().slice(0, 200),
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, data: { supplier, entry } });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
