const express = require('express');
const router = express.Router();
const Batch = require('../models/Batch');
const Medicine = require('../models/Medicine');
const Supplier = require('../models/Supplier');
const SupplierLedger = require('../models/SupplierLedger');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { checkAndCreateAlerts } = require('../services/notification.service');
const { parseExpiryDate } = require('../utils/dates');
const { toPaisa, fromPaisa } = require('../utils/money');
const { sanitizeAttachmentUrl } = require('../services/storage.service');

router.use(authenticate, checkSubscription);

// GET /api/stock/history — Recent purchases globally
router.get('/history', async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const total = await Batch.countDocuments({ pharmacyId: req.user.pharmacyId });
    const batches = await Batch.find({ pharmacyId: req.user.pharmacyId })
      .sort({ createdAt: -1 })
      .skip((parseInt(page) - 1) * parseInt(limit))
      .limit(parseInt(limit))
      .populate('medicineId', 'name genericName unit')
      .populate('supplierId', 'name');

    res.json({
      success: true,
      data: batches,
      pagination: {
        total,
        page: parseInt(page),
        limit: parseInt(limit),
        pages: Math.ceil(total / parseInt(limit)),
      },
    });
  } catch (err) {
    next(err);
  }
});

// POST /api/stock — Add new batch (supports Nepal 10+1 bonus qty, trade discount, MRP check & supplier credit ledger)
router.post('/', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const {
      medicineId,
      supplierId,
      batchNumber,
      expiryDate,
      purchaseDate,
      purchasePrice,
      sellingPrice,
      mrp,
      bonusQuantity = 0,
      tradeDiscountPct = 0,
      purchasePaymentType = 'cash',
      supplierInvoiceNo = '',
      invoiceAttachmentUrl = '',
      initialQuantity,
      quantity,
      notes,
    } = req.body;

    const paidQty = Number(initialQuantity ?? quantity);
    const bonusQty = Math.max(0, Number(bonusQuantity) || 0);
    if (!Number.isFinite(paidQty) || paidQty <= 0) {
      return res.status(400).json({ success: false, message: 'Valid positive quantity is required' });
    }

    const totalStockQty = paidQty + bonusQty;
    const rawUnitCost = Math.max(0, Number(purchasePrice) || 0);
    const discPct = Math.min(100, Math.max(0, Number(tradeDiscountPct) || 0));
    const invoiceTotalPaisa = Math.round(toPaisa(rawUnitCost) * paidQty * (1 - discPct / 100));
    const effectiveUnitCost = fromPaisa(Math.round(invoiceTotalPaisa / totalStockQty));

    // Verify medicine belongs to pharmacy
    const medicine = await Medicine.findOne({ _id: medicineId, pharmacyId });
    if (!medicine) {
      return res.status(404).json({ success: false, message: 'Medicine not found' });
    }

    const numericMrp = mrp !== undefined && mrp !== null && mrp !== '' ? Number(mrp) : null;
    const finalSelling = sellingPrice !== undefined && sellingPrice !== null && sellingPrice !== ''
      ? Number(sellingPrice)
      : medicine.sellingPrice;

    if (numericMrp !== null && Number.isFinite(numericMrp) && finalSelling > numericMrp) {
      return res.status(400).json({
        success: false,
        message: `Selling price (NPR ${finalSelling}) cannot exceed printed MRP (NPR ${numericMrp}).`,
      });
    }

    const parsedExpiry = parseExpiryDate(expiryDate);
    const payType = purchasePaymentType === 'credit' ? 'credit' : 'cash';

    const safeInvoiceUrl = sanitizeAttachmentUrl(invoiceAttachmentUrl);
    if (invoiceAttachmentUrl && !safeInvoiceUrl) {
      return res.status(400).json({ success: false, message: 'Invoice attachment URL must be a valid https:// URL.' });
    }

    const batch = await Batch.create({
      pharmacyId,
      medicineId,
      supplierId: supplierId || undefined,
      batchNumber: batchNumber ? String(batchNumber).toUpperCase() : '',
      expiryDate: parsedExpiry,
      purchaseDate: purchaseDate || new Date(),
      purchasePrice: effectiveUnitCost,
      sellingPrice: finalSelling,
      mrp: numericMrp,
      bonusQuantity: bonusQty,
      tradeDiscountPct: discPct,
      purchasePaymentType: payType,
      supplierInvoiceNo: String(supplierInvoiceNo || '').trim().slice(0, 60),
      invoiceAttachmentUrl: safeInvoiceUrl,
      initialQuantity: totalStockQty,
      quantity: totalStockQty,
      notes,
    });

    // Credit purchase increases supplier payable ledger automatically
    if (payType === 'credit' && supplierId && invoiceTotalPaisa > 0) {
      const invoiceTotal = fromPaisa(invoiceTotalPaisa);
      const updatedSupplier = await Supplier.findOneAndUpdate(
        { _id: supplierId, pharmacyId },
        { $inc: { payableBalance: invoiceTotal } },
        { returnDocument: 'after' },
      );
      if (updatedSupplier) {
        await SupplierLedger.create({
          pharmacyId,
          supplierId,
          batchId: batch._id,
          entryType: 'purchase_credit',
          amount: invoiceTotal,
          balanceAfter: updatedSupplier.payableBalance,
          reference: batch.supplierInvoiceNo || batch.batchNumber,
          notes: `${medicine.name} (${paidQty}${bonusQty > 0 ? `+${bonusQty} free` : ''})`,
          createdBy: req.user._id,
        });
      }
    }

    // Check for alerts immediately
    await checkAndCreateAlerts(pharmacyId, medicineId);

    res.status(201).json({
      success: true,
      data: batch,
      meta: { paidQty, bonusQty, totalStockQty, effectiveUnitCost, invoiceTotal: fromPaisa(invoiceTotalPaisa) },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/stock/:medicineId — All batches for a medicine
router.get('/:medicineId', async (req, res, next) => {
  try {
    const batches = await Batch.find({
      medicineId: req.params.medicineId,
      pharmacyId: req.user.pharmacyId,
    })
      .populate('supplierId', 'name')
      .sort({ expiryDate: 1 });

    res.json({ success: true, data: batches });
  } catch (err) {
    next(err);
  }
});

// GET /api/stock/batch/:batchId — Single batch detail
router.get('/batch/:batchId', async (req, res, next) => {
  try {
    const batch = await Batch.findOne({
      _id: req.params.batchId,
      pharmacyId: req.user.pharmacyId,
    })
      .populate('medicineId', 'name genericName unit')
      .populate('supplierId', 'name');

    if (!batch) {
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }

    res.json({ success: true, data: batch });
  } catch (err) {
    next(err);
  }
});

// PUT /api/stock/batch/:batchId — Update batch
router.put('/batch/:batchId', async (req, res, next) => {
  try {
    const updates = { ...req.body };
    delete updates.pharmacyId;
    if (updates.invoiceAttachmentUrl !== undefined) {
      const safe = sanitizeAttachmentUrl(updates.invoiceAttachmentUrl);
      if (updates.invoiceAttachmentUrl && !safe) {
        return res.status(400).json({ success: false, message: 'Invoice attachment URL must be a valid https:// URL.' });
      }
      updates.invoiceAttachmentUrl = safe;
    }
    const batch = await Batch.findOneAndUpdate(
      { _id: req.params.batchId, pharmacyId: req.user.pharmacyId },
      { $set: updates },
      { returnDocument: 'after' }
    );
    if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });
    res.json({ success: true, data: batch });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/stock/batch/:batchId — Delete batch
router.delete('/batch/:batchId', async (req, res, next) => {
  try {
    const batch = await Batch.findOneAndDelete({ _id: req.params.batchId, pharmacyId: req.user.pharmacyId });
    if (!batch) return res.status(404).json({ success: false, message: 'Batch not found' });
    res.json({ success: true, message: 'Batch deleted successfully' });
  } catch (err) {
    next(err);
  }
});

// POST /api/stock/bulk — Bulk add batches
router.post('/bulk', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const { batches } = req.body;

    if (!batches || !Array.isArray(batches)) {
      return res.status(400).json({ success: false, message: 'Batches array is required' });
    }

    const createdBatches = [];
    for (const item of batches) {
       // Basic validation and parsing
       let parsedExpiry = item.expiryDate;
       if (typeof item.expiryDate === 'string' && item.expiryDate.includes('/')) {
         const [month, year] = item.expiryDate.split('/');
         const dayjs = require('dayjs');
         parsedExpiry = dayjs(`${year}-${month}-01`).endOf('month').toDate();
       }

       const batch = await Batch.create({
         ...item,
         pharmacyId,
         batchNumber: item.batchNumber?.toUpperCase(),
         expiryDate: parsedExpiry,
         purchaseDate: item.purchaseDate || new Date(),
         quantity: item.initialQuantity || item.quantity,
         initialQuantity: item.initialQuantity || item.quantity
       });
       
       await checkAndCreateAlerts(pharmacyId, item.medicineId);
       createdBatches.push(batch);
    }

    res.status(201).json({ success: true, count: createdBatches.length, data: createdBatches });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
