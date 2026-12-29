/**
 * Estimate Billing routes — create saved EST-xxxx quotes (zero stock impact),
 * preview/print, cancel, or convert atomically to finalized FIFO/FEFO sales.
 */
const express = require('express');
const router = express.Router();
const Estimate = require('../models/Estimate');
const { authenticate, checkSubscription } = require('../middleware/auth');
const {
  createEstimate,
  convertEstimateToSale,
  cancelEstimate,
} = require('../services/estimate.service');
const { BillingError } = require('../services/fifo.service');

router.use(authenticate, checkSubscription);

// GET /api/estimates — List saved estimates
router.get('/', async (req, res, next) => {
  try {
    const query = { pharmacyId: req.user.pharmacyId };
    if (req.query.status && ['draft', 'converted', 'cancelled'].includes(req.query.status)) {
      query.status = req.query.status;
    }
    const estimates = await Estimate.find(query)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('createdBy', 'name')
      .populate('customerId', 'name phone');

    res.json({ success: true, data: estimates });
  } catch (err) {
    next(err);
  }
});

// GET /api/estimates/:id — Single estimate
router.get('/:id', async (req, res, next) => {
  try {
    const estimate = await Estimate.findOne({
      _id: req.params.id,
      pharmacyId: req.user.pharmacyId,
    })
      .populate('createdBy', 'name')
      .populate('customerId', 'name phone udharoBalance');

    if (!estimate) {
      return res.status(404).json({ success: false, message: 'Estimate not found' });
    }
    res.json({ success: true, data: estimate });
  } catch (err) {
    next(err);
  }
});

// POST /api/estimates — Create estimate (does NOT deduct stock)
router.post('/', async (req, res, next) => {
  try {
    const {
      items,
      discount = 0,
      customerId = null,
      customerName = '',
      customerPhone = '',
      notes = '',
      validDays = 7,
    } = req.body;

    const estimate = await createEstimate({
      pharmacyId: req.user.pharmacyId,
      items,
      discount,
      customerId,
      customerName,
      customerPhone,
      notes,
      validDays,
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, data: estimate });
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

// POST /api/estimates/:id/convert — Convert estimate atomically into finalized sale
router.post('/:id/convert', async (req, res, next) => {
  try {
    const result = await convertEstimateToSale({
      estimateId: req.params.id,
      pharmacyId: req.user.pharmacyId,
      actorId: req.user._id,
      paymentMethod: req.body?.paymentMethod || 'cash',
      cashAmount: req.body?.cashAmount,
      digitalAmount: req.body?.digitalAmount,
      creditAmount: req.body?.creditAmount,
      customerId: req.body?.customerId,
      notes: req.body?.notes,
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

// DELETE /api/estimates/:id — Cancel draft estimate
router.delete('/:id', async (req, res, next) => {
  try {
    const estimate = await cancelEstimate(req.params.id, req.user.pharmacyId);
    res.json({ success: true, data: estimate, message: 'Estimate cancelled' });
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
