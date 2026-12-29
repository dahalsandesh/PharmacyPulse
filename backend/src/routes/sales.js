const express = require('express');
const router = express.Router();
const Sale = require('../models/Sale');
const SaleItem = require('../models/SaleItem');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { processSale, voidSale, BillingError } = require('../services/fifo.service');

router.use(authenticate, checkSubscription);

// POST /api/sales — Record finalized sale (or non-IRD estimate sale) with FEFO/FIFO
router.post('/', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const {
      items,
      paymentMethod,
      discount = 0,
      notes = '',
      prescriptionNote = '',
      soldById,
      cashAmount,
      digitalAmount,
      creditAmount,
      customerId,
      customerName,
      customerPhone,
      source = 'web_pos',
      allowPriceOverride = false,
    } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'At least one item required' });
    }

    const result = await processSale(
      pharmacyId,
      items,
      paymentMethod || 'cash',
      discount,
      soldById || req.user._id,
      notes,
      {
        cashAmount,
        digitalAmount,
        creditAmount,
        customerId,
        customerName,
        customerPhone,
        prescriptionNote,
        source,
        allowPriceOverride: Boolean(allowPriceOverride && req.user.role === 'admin'),
      },
    );

    res.status(201).json({ success: true, data: result });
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

// GET /api/sales — List with date/payment/search filters
router.get('/', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const { from, to, paymentMethod, search, page = 1, limit = 20 } = req.query;

    const query = { pharmacyId };
    if (from || to) {
      query.saleDate = {};
      if (from) query.saleDate.$gte = new Date(from);
      if (to) query.saleDate.$lte = new Date(to);
    }
    if (paymentMethod) query.paymentMethod = paymentMethod;
    if (search) {
      const escaped = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { invoiceNumber: { $regex: escaped, $options: 'i' } },
        { customerName: { $regex: escaped, $options: 'i' } },
      ];
    }

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const total = await Sale.countDocuments(query);
    const sales = await Sale.find(query)
      .sort({ saleDate: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .populate('soldBy', 'name');

    const salesWithItems = await Promise.all(
      sales.map(async (sale) => {
        const items = await SaleItem.find({ saleId: sale._id });
        const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);
        return {
          ...sale.toObject(),
          itemCount,
          itemNames: items.map((i) => i.medicineName).join(', '),
        };
      }),
    );

    res.json({
      success: true,
      data: salesWithItems,
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(total / safeLimit),
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/sales/:id — Sale detail with items
router.get('/:id', async (req, res, next) => {
  try {
    const sale = await Sale.findOne({
      _id: req.params.id,
      pharmacyId: req.user.pharmacyId,
    })
      .populate('soldBy', 'name')
      .populate('customerId', 'name phone udharoBalance');

    if (!sale) {
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }

    const items = await SaleItem.find({ saleId: sale._id });
    res.json({ success: true, data: { ...sale.toObject(), items } });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/sales/:id — Void sale and restore stock + Udharo balance
router.delete('/:id', async (req, res, next) => {
  try {
    const reason = String(req.body?.reason || '').trim();
    if (!reason) {
      return res.status(400).json({ success: false, message: 'Void reason is required' });
    }

    const sale = await voidSale(req.params.id, reason, req.user.pharmacyId, req.user._id);
    res.json({ success: true, data: sale, message: 'Sale voided and stock restored' });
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
