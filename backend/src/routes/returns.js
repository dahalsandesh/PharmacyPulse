const express = require('express');
const router = express.Router();
const mongoose = require('mongoose');
const SalesReturn = require('../models/SalesReturn');
const PurchaseReturn = require('../models/PurchaseReturn');
const Sale = require('../models/Sale');
const SaleItem = require('../models/SaleItem');
const Batch = require('../models/Batch');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { updateTodayReport } = require('../services/dailyReport.service');
const { toPaisa, fromPaisa, roundQty } = require('../utils/money');

router.use(authenticate, checkSubscription);

// POST /api/returns/sales — Tenant-isolated partial/full return with returnedQty cap
router.post('/sales', async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const pharmacyId = req.user.pharmacyId;
    const { saleId, items, reason } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      throw new Error('No items to return');
    }
    if (!reason || !String(reason).trim()) {
      throw new Error('Return reason is required');
    }

    const sale = await Sale.findOne({ _id: saleId, pharmacyId }).session(session);
    if (!sale) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Sale not found' });
    }
    if (sale.isVoided) {
      throw new Error('Cannot return items from a voided sale');
    }

    let totalRefundPaisa = 0;
    let totalCOGSPaisa = 0;
    const returnItems = [];

    for (const item of items) {
      const qty = roundQty(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        throw new Error('Return quantity must be greater than zero');
      }

      const saleItem = await SaleItem.findOne({ _id: item.saleItemId, saleId: sale._id }).session(session);
      if (!saleItem) throw new Error(`Sale item not found: ${item.saleItemId}`);
      if (saleItem.itemType === 'service' || !saleItem.batchId) {
        throw new Error(`Cannot stock-return service charge: ${saleItem.medicineName}`);
      }

      const alreadyReturned = roundQty(saleItem.returnedQty || 0);
      const maxReturnable = roundQty(saleItem.quantity - alreadyReturned);
      if (qty > maxReturnable + 1e-9) {
        throw new Error(
          `Cannot return ${qty} of ${saleItem.medicineName}: only ${maxReturnable} remaining returnable`,
        );
      }

      const lineRefundPaisa = Math.round(toPaisa(saleItem.unitPrice) * qty);
      const lineCOGSPaisa = Math.round(toPaisa(saleItem.purchasePriceSnapshot || 0) * qty);
      totalRefundPaisa += lineRefundPaisa;
      totalCOGSPaisa += lineCOGSPaisa;

      saleItem.returnedQty = roundQty(alreadyReturned + qty);
      await saleItem.save({ session });

      const batch = await Batch.findOne({ _id: saleItem.batchId, pharmacyId }).session(session);
      if (batch) {
        batch.quantity = roundQty(batch.quantity + qty);
        if (batch.status === 'depleted') batch.status = 'active';
        await batch.save({ session });
      }

      returnItems.push({
        batchId: saleItem.batchId,
        medicineId: saleItem.medicineId,
        quantity: qty,
        refundAmount: fromPaisa(lineRefundPaisa),
      });
    }

    const totalRefund = fromPaisa(totalRefundPaisa);
    const totalCOGS = fromPaisa(totalCOGSPaisa);
    const [salesReturn] = await SalesReturn.create(
      [
        {
          pharmacyId,
          saleId: sale._id,
          items: returnItems,
          totalRefund,
          reason: String(reason).trim(),
          processedBy: req.user._id,
        },
      ],
      { session },
    );

    const totalUnits = roundQty(items.reduce((sum, i) => sum + Number(i.quantity), 0));
    await updateTodayReport(
      pharmacyId,
      { revenue: -totalRefund, cogs: -totalCOGS, units: -totalUnits },
      session,
    );

    await session.commitTransaction();
    res.status(201).json({ success: true, data: salesReturn });
  } catch (err) {
    await session.abortTransaction();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    session.endSession();
  }
});

// GET /api/returns/sales
router.get('/sales', async (req, res, next) => {
  try {
    const returns = await SalesReturn.find({ pharmacyId: req.user.pharmacyId })
      .sort({ returnDate: -1 })
      .populate('saleId', 'invoiceNumber')
      .populate('processedBy', 'name')
      .populate('items.medicineId', 'name genericName');
    res.json({ success: true, data: returns });
  } catch (err) {
    next(err);
  }
});

// POST /api/returns/purchases
router.post('/purchases', async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const pharmacyId = req.user.pharmacyId;
    const { batchId, quantity, reason } = req.body;
    const qty = roundQty(quantity);

    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error('Return quantity must be greater than zero');
    }

    const batch = await Batch.findOne({ _id: batchId, pharmacyId }).session(session);
    if (!batch) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Batch not found' });
    }
    if (batch.quantity < qty) {
      throw new Error('Return quantity exceeds current batch stock');
    }

    const refundAmount = fromPaisa(Math.round(toPaisa(batch.purchasePrice) * qty));
    batch.quantity = roundQty(batch.quantity - qty);
    if (batch.quantity <= 0) {
      batch.quantity = 0;
      batch.status = 'depleted';
    }
    await batch.save({ session });

    const [purchaseReturn] = await PurchaseReturn.create(
      [
        {
          pharmacyId,
          batchId,
          medicineId: batch.medicineId,
          supplierId: batch.supplierId,
          quantity: qty,
          refundAmount,
          reason: String(reason || '').trim() || 'Supplier return',
          processedBy: req.user._id,
        },
      ],
      { session },
    );

    await session.commitTransaction();
    res.status(201).json({ success: true, data: purchaseReturn });
  } catch (err) {
    await session.abortTransaction();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    session.endSession();
  }
});

// GET /api/returns/purchases
router.get('/purchases', async (req, res, next) => {
  try {
    const returns = await PurchaseReturn.find({ pharmacyId: req.user.pharmacyId })
      .sort({ returnDate: -1 })
      .populate('batchId', 'batchNumber')
      .populate('medicineId', 'name genericName')
      .populate('supplierId', 'name')
      .populate('processedBy', 'name');
    res.json({ success: true, data: returns });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/returns/sales/:id
router.delete('/sales/:id', async (req, res, next) => {
  try {
    const ret = await SalesReturn.findOneAndDelete({ _id: req.params.id, pharmacyId: req.user.pharmacyId });
    if (!ret) return res.status(404).json({ success: false, message: 'Return not found' });
    res.json({ success: true, message: 'Return deleted' });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/returns/purchases/:id
router.delete('/purchases/:id', async (req, res, next) => {
  try {
    const ret = await PurchaseReturn.findOneAndDelete({ _id: req.params.id, pharmacyId: req.user.pharmacyId });
    if (!ret) return res.status(404).json({ success: false, message: 'Return not found' });
    res.json({ success: true, message: 'Return deleted' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
