/**
 * Customer Khata (Udharo) routes — manage pharmacy customers, credit balances,
 * ledger history, and atomic Udharo payment settlements.
 */
const express = require('express');
const router = express.Router();
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { settleCustomerUdharo } = require('../services/customer.service');
const { BillingError } = require('../services/fifo.service');

router.use(authenticate, checkSubscription);

// GET /api/customers — List customers for pharmacy
router.get('/', async (req, res, next) => {
  try {
    const query = { pharmacyId: req.user.pharmacyId, isActive: true };
    if (req.query.search) {
      const escaped = String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { phone: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (req.query.withDue === 'true') {
      query.udharoBalance = { $gt: 0 };
    }
    const customers = await Customer.find(query).sort({ udharoBalance: -1, name: 1 });
    res.json({ success: true, data: customers });
  } catch (err) {
    next(err);
  }
});

// POST /api/customers — Create customer
router.post('/', async (req, res, next) => {
  try {
    const { name, phone, address = '', notes = '' } = req.body;
    if (!name || !String(name).trim() || !phone || !String(phone).trim()) {
      return res.status(400).json({ success: false, message: 'Customer name and phone are required' });
    }
    const customer = await Customer.create({
      pharmacyId: req.user.pharmacyId,
      name: String(name).trim(),
      phone: String(phone).trim(),
      address: String(address || '').trim(),
      notes: String(notes || '').trim(),
      udharoBalance: 0,
    });
    res.status(201).json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
});

// PUT /api/customers/:id — Update customer contact info
router.put('/:id', async (req, res, next) => {
  try {
    const { name, phone, address, notes } = req.body;
    const update = {};
    if (name !== undefined) update.name = String(name).trim();
    if (phone !== undefined) update.phone = String(phone).trim();
    if (address !== undefined) update.address = String(address).trim();
    if (notes !== undefined) update.notes = String(notes).trim();

    const customer = await Customer.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: req.user.pharmacyId },
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    res.json({ success: true, data: customer });
  } catch (err) {
    next(err);
  }
});

// GET /api/customers/:id/ledger — Ledger entries for a customer
router.get('/:id/ledger', async (req, res, next) => {
  try {
    const customer = await Customer.findOne({
      _id: req.params.id,
      pharmacyId: req.user.pharmacyId,
    });
    if (!customer) {
      return res.status(404).json({ success: false, message: 'Customer not found' });
    }
    const entries = await CustomerLedger.find({
      pharmacyId: req.user.pharmacyId,
      customerId: customer._id,
    })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('actorId', 'name');

    res.json({ success: true, data: { customer, entries } });
  } catch (err) {
    next(err);
  }
});

// POST /api/customers/:id/settle — Record Udharo payment settlement
router.post('/:id/settle', async (req, res, next) => {
  try {
    const { amount, paymentMethod = 'cash', notes = '' } = req.body;
    const result = await settleCustomerUdharo({
      pharmacyId: req.user.pharmacyId,
      customerId: req.params.id,
      amount,
      paymentMethod,
      notes,
      actorId: req.user._id,
    });
    res.json({ success: true, data: result });
  } catch (err) {
    if (err instanceof BillingError) {
      return res.status(err.statusCode).json({
        success: false,
        code: err.code,
        message: err.message,
      });
    }
    next(err);
  }
});

module.exports = router;
