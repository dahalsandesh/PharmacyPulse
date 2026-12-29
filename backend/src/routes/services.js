/**
 * Clinic & Pharmacy Services CRUD routes (Dressing, Injection, BP Check, Doctor Fee, etc.).
 * Non-inventory charges that can be billed alongside medicines on Sales and Estimates.
 */
const express = require('express');
const router = express.Router();
const ServiceItem = require('../models/ServiceItem');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.use(authenticate, checkSubscription);

// GET /api/services
router.get('/', async (req, res, next) => {
  try {
    const query = { pharmacyId: req.user.pharmacyId, isActive: true };
    if (req.query.category) query.category = req.query.category;
    const items = await ServiceItem.find(query).sort({ category: 1, name: 1 });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

// POST /api/services
router.post('/', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const { name, category = 'other', price, taxExempt = true, notes = '' } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ success: false, message: 'Service name is required' });
    }
    const numericPrice = Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      return res.status(400).json({ success: false, message: 'Valid non-negative price is required' });
    }

    const item = await ServiceItem.create({
      pharmacyId: req.user.pharmacyId,
      name: String(name).trim(),
      category,
      price: numericPrice,
      taxExempt: Boolean(taxExempt),
      notes: String(notes || '').trim(),
    });
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
});

// PUT /api/services/:id
router.put('/:id', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const update = {};
    if (req.body.name !== undefined) update.name = String(req.body.name).trim();
    if (req.body.category !== undefined) update.category = req.body.category;
    if (req.body.price !== undefined) {
      const p = Number(req.body.price);
      if (!Number.isFinite(p) || p < 0) {
        return res.status(400).json({ success: false, message: 'Valid non-negative price is required' });
      }
      update.price = p;
    }
    if (req.body.taxExempt !== undefined) update.taxExempt = Boolean(req.body.taxExempt);
    if (req.body.notes !== undefined) update.notes = String(req.body.notes).trim();
    if (req.body.isActive !== undefined) update.isActive = Boolean(req.body.isActive);

    const item = await ServiceItem.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: req.user.pharmacyId },
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!item) return res.status(404).json({ success: false, message: 'Service not found' });
    res.json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/services/:id — Soft deactivate
router.delete('/:id', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const item = await ServiceItem.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: req.user.pharmacyId },
      { $set: { isActive: false } },
      { new: true },
    );
    if (!item) return res.status(404).json({ success: false, message: 'Service not found' });
    res.json({ success: true, message: 'Service removed' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
