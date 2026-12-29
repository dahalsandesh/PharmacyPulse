const express = require('express');
const router = express.Router();
const Medicine = require('../models/Medicine');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { getAllMedicinesWithStock, getMedicineWithStock } = require('../services/stockLevel.service');
const { getExpiringBatches, getLowStockMedicines } = require('../services/alert.service');

router.use(authenticate, checkSubscription);

// GET /api/medicines
router.get('/', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const { search, category, stockStatus, page = 1, limit = 50 } = req.query;

    const results = await getAllMedicinesWithStock(pharmacyId, {
      search,
      category,
      stockStatus,
    });

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const start = (safePage - 1) * safeLimit;
    const paginated = results.slice(start, start + safeLimit);

    res.json({
      success: true,
      data: paginated,
      pagination: {
        total: results.length,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(results.length / safeLimit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/lookup?barcode=... — Fast exact barcode lookup for USB, web cam & mobile scanners
router.get('/lookup', async (req, res, next) => {
  try {
    const barcode = String(req.query.barcode || '').trim();
    if (!barcode) {
      return res.status(400).json({ success: false, message: 'Barcode query parameter is required' });
    }
    const med = await Medicine.findOne({
      pharmacyId: req.user.pharmacyId,
      barcode,
      isActive: true,
    });
    if (!med) {
      return res.json({ success: true, data: { found: false, barcode, medicine: null } });
    }
    const withStock = await getMedicineWithStock(med._id, req.user.pharmacyId);
    res.json({ success: true, data: { found: true, barcode, medicine: withStock } });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/categories
router.get('/categories', async (req, res, next) => {
  try {
    const categories = await Medicine.distinct('category', { pharmacyId: req.user.pharmacyId });
    res.json({ success: true, data: categories });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/types
router.get('/types', async (req, res, next) => {
  try {
    const types = await Medicine.distinct('type', { pharmacyId: req.user.pharmacyId });
    res.json({ success: true, data: types });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/manufacturers
router.get('/manufacturers', async (req, res, next) => {
  try {
    const items = await Medicine.distinct('manufacturer', { pharmacyId: req.user.pharmacyId });
    res.json({ success: true, data: items });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/units
router.get('/units', async (req, res, next) => {
  try {
    const units = await Medicine.distinct('unit', { pharmacyId: req.user.pharmacyId });
    res.json({ success: true, data: units });
  } catch (err) {
    next(err);
  }
});

// POST /api/medicines
router.post('/', async (req, res, next) => {
  try {
    const payload = { ...req.body };
    delete payload.pharmacyId;
    const medicine = await Medicine.create({ ...payload, pharmacyId: req.user.pharmacyId });
    res.status(201).json({ success: true, data: medicine });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/expiring
router.get('/expiring', async (req, res, next) => {
  try {
    const days = parseInt(req.query.days, 10) || 90;
    const batches = await getExpiringBatches(req.user.pharmacyId, days);
    res.json({ success: true, data: batches });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/low-stock
router.get('/low-stock', async (req, res, next) => {
  try {
    const medicines = await getLowStockMedicines(req.user.pharmacyId);
    res.json({ success: true, data: medicines });
  } catch (err) {
    next(err);
  }
});

// GET /api/medicines/:id — Strictly tenant-scoped
router.get('/:id', async (req, res, next) => {
  try {
    const result = await getMedicineWithStock(req.params.id, req.user.pharmacyId);
    if (!result) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
});

// PUT /api/medicines/:id
router.put('/:id', async (req, res, next) => {
  try {
    const payload = { ...req.body };
    delete payload.pharmacyId;
    const medicine = await Medicine.findOneAndUpdate(
      { _id: req.params.id, pharmacyId: req.user.pharmacyId },
      payload,
      { new: true, runValidators: true },
    );
    if (!medicine) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }
    res.json({ success: true, data: medicine });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/medicines/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const medicine = await Medicine.findOneAndDelete({
      _id: req.params.id,
      pharmacyId: req.user.pharmacyId,
    });
    if (!medicine) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }
    res.json({ success: true, message: 'Medicine deleted successfully' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
