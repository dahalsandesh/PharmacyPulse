/**
 * Atomic FEFO/FIFO checkout & void service for PharmacyPulse.
 *
 * Key invariants enforced here:
 * - Never sells expired batches (expiryDate < startOfTodayNepal()).
 * - Server computes authoritative prices, discounts, optional VAT (default OFF), and split tenders.
 * - Uses atomic per-pharmacy invoice sequences (INV-0001) inside MongoDB transactions.
 * - Snapshots purchasePriceSnapshot & medicineName on every SaleItem for receipt/COGS permanence.
 * - Reverses stock, DailyReport, and customer Udharo balance atomically on void (single void only).
 */
const mongoose = require('mongoose');
const Batch = require('../models/Batch');
const Customer = require('../models/Customer');
const CustomerLedger = require('../models/CustomerLedger');
const Medicine = require('../models/Medicine');
const ServiceItem = require('../models/ServiceItem');
const Pharmacy = require('../models/Pharmacy');
const Sale = require('../models/Sale');
const SaleItem = require('../models/SaleItem');
const { toPaisa, fromPaisa, roundQty } = require('../utils/money');
const { startOfTodayNepal } = require('../utils/dates');
const {
  computeBillTotals,
  resolvePaymentSplit,
  formatBillNumber,
  getBillingSettings,
} = require('./billing.service');
const { updateTodayReport } = require('./dailyReport.service');
const { checkAndCreateAlerts } = require('./notification.service');

class BillingError extends Error {
  constructor(message, statusCode = 400, code = 'BILLING_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

async function allocateSaleItems(pharmacyId, rawItems, session, allowPriceOverride = false) {
  const todayStart = startOfTodayNepal();
  const allocated = [];
  let totalCOGS = 0;

  // Deterministic ordering reduces lock contention between concurrent cashiers
  const ordered = [...rawItems].sort((a, b) =>
    String(a.serviceId || a.medicineId || '').localeCompare(String(b.serviceId || b.medicineId || '')),
  );

  for (const item of ordered) {
    const qty = roundQty(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new BillingError('Item quantity must be greater than zero', 400, 'INVALID_QUANTITY');
    }

    // Non-inventory clinic/pharmacy service charge (dressing, injection, doctor fee, etc.)
    if (item.itemType === 'service' || (item.serviceId && !item.medicineId)) {
      const service = await ServiceItem.findOne({ _id: item.serviceId, pharmacyId, isActive: true }).session(session);
      if (!service) {
        throw new BillingError('Service not found in this pharmacy', 404, 'SERVICE_NOT_FOUND');
      }
      const unitPrice =
        allowPriceOverride && item.unitPrice !== undefined && Number(item.unitPrice) >= 0
          ? Number(item.unitPrice)
          : Number(service.price || 0);
      allocated.push({
        pharmacyId,
        itemType: 'service',
        batchId: null,
        medicineId: null,
        serviceId: service._id,
        medicineName: service.name,
        category: service.category,
        taxExempt: service.taxExempt,
        batchNumber: 'SERVICE',
        expiryDate: null,
        purchasePriceSnapshot: 0,
        quantity: qty,
        unitPrice,
      });
      continue;
    }

    const medicine = await Medicine.findOne({ _id: item.medicineId, pharmacyId }).session(session);
    if (!medicine) {
      throw new BillingError('Medicine not found in this pharmacy', 404, 'MEDICINE_NOT_FOUND');
    }

    const activeBatches = await Batch.find({
      pharmacyId,
      medicineId: medicine._id,
      status: 'active',
      quantity: { $gt: 0 },
    })
      .sort({ expiryDate: 1 })
      .session(session);

    const validBatches = activeBatches.filter(
      (b) => !b.expiryDate || new Date(b.expiryDate).getTime() >= todayStart.getTime(),
    );

    const validStock = roundQty(validBatches.reduce((sum, b) => sum + b.quantity, 0));
    if (validStock + 1e-9 < qty) {
      const hasExpired = activeBatches.length > validBatches.length;
      const msg = hasExpired
        ? `Insufficient valid stock for ${medicine.name}: only ${validStock} non-expired units available`
        : `Insufficient stock for ${medicine.name}: only ${validStock} units available`;
      throw new BillingError(msg, 400, hasExpired ? 'EXPIRED_STOCK_ONLY' : 'INSUFFICIENT_STOCK');
    }

    let remaining = qty;
    for (const batch of validBatches) {
      if (remaining <= 0) break;
      const deduct = roundQty(Math.min(batch.quantity, remaining));
      batch.quantity = roundQty(batch.quantity - deduct);
      if (batch.quantity <= 0) {
        batch.quantity = 0;
        batch.status = 'depleted';
      }
      await batch.save({ session });

      const authoritativePrice = Number(batch.sellingPrice || medicine.sellingPrice || 0);
      const unitPrice =
        allowPriceOverride && item.unitPrice !== undefined && Number(item.unitPrice) >= 0
          ? Number(item.unitPrice)
          : authoritativePrice;

      totalCOGS += batch.purchasePrice * deduct;
      allocated.push({
        pharmacyId,
        batchId: batch._id,
        medicineId: medicine._id,
        medicineName: medicine.name,
        category: medicine.category,
        taxExempt: medicine.taxExempt,
        batchNumber: batch.batchNumber || '',
        expiryDate: batch.expiryDate,
        purchasePriceSnapshot: batch.purchasePrice,
        quantity: deduct,
        unitPrice,
      });

      remaining = roundQty(remaining - deduct);
    }
  }

  return { allocated, totalCOGS: fromPaisa(toPaisa(totalCOGS)) };
}

async function processSale(
  pharmacyId,
  items,
  paymentMethod = 'cash',
  discount = 0,
  soldBy = null,
  notes = '',
  options = {},
) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new BillingError('At least one item is required', 400, 'EMPTY_CART');
  }

  const externalSession = options.session || null;
  const session = externalSession || (await mongoose.startSession());
  if (!externalSession) session.startTransaction();

  try {
    const pharmacy = await Pharmacy.findOneAndUpdate(
      { _id: pharmacyId },
      { $inc: { nextInvoiceSeq: 1 } },
      { new: false, session },
    );
    if (!pharmacy) {
      throw new BillingError('Pharmacy not found', 404, 'PHARMACY_NOT_FOUND');
    }

    const billing = getBillingSettings(pharmacy);
    const allowOverride = Boolean(options.allowPriceOverride && billing.allowPriceOverride);
    const { allocated, totalCOGS } = await allocateSaleItems(
      pharmacyId,
      items,
      session,
      allowOverride,
    );

    let totals;
    try {
      totals = computeBillTotals({
        items: allocated,
        discount,
        vatEnabled: billing.vatEnabled,
      });
    } catch (err) {
      throw new BillingError(err.message, 400, 'INVALID_TOTALS');
    }

    let tender;
    try {
      tender = resolvePaymentSplit(totals.totalAmount, {
        paymentMethod,
        cashAmount: options.cashAmount,
        digitalAmount: options.digitalAmount,
        creditAmount: options.creditAmount,
      });
    } catch (err) {
      throw new BillingError(err.message, 400, 'INVALID_PAYMENT');
    }

    let customer = null;
    if (options.customerId) {
      customer = await Customer.findOne({ _id: options.customerId, pharmacyId }).session(session);
      if (!customer) {
        throw new BillingError('Customer not found in this pharmacy', 404, 'CUSTOMER_NOT_FOUND');
      }
    }
    if (tender.creditAmount > 0 && !customer) {
      throw new BillingError(
        'Select a customer to record credit (Udharo) sales',
        400,
        'CUSTOMER_REQUIRED_FOR_CREDIT',
      );
    }

    const seq = pharmacy.nextInvoiceSeq || 1;
    const invoiceNumber = formatBillNumber('INV', seq);

    const [sale] = await Sale.create(
      [
        {
          pharmacyId,
          invoiceNumber,
          billType: billing.vatEnabled ? 'tax_invoice' : 'estimate',
          totalAmount: totals.totalAmount,
          subtotal: totals.subtotal,
          taxAmount: totals.taxAmount,
          vatEnabled: billing.vatEnabled,
          discount: totals.discount,
          taxDisclaimer: billing.activeDisclaimer,
          paymentMethod: tender.paymentMethod,
          cashAmount: tender.cashAmount,
          digitalAmount: tender.digitalAmount,
          creditAmount: tender.creditAmount,
          customerId: customer?._id || null,
          customerName: customer?.name || options.customerName || '',
          customerPhone: customer?.phone || options.customerPhone || '',
          estimateId: options.estimateId || null,
          source: options.source || 'web_pos',
          notes: String(notes || '').trim(),
          prescriptionNote: String(options.prescriptionNote || '').trim(),
          soldBy,
        },
      ],
      { session },
    );

    const saleItemDocs = totals.items.map((line) => ({
      pharmacyId,
      saleId: sale._id,
      itemType: line.itemType || 'medicine',
      batchId: line.batchId || null,
      medicineId: line.medicineId || null,
      serviceId: line.serviceId || null,
      medicineName: line.medicineName,
      batchNumber: line.batchNumber,
      expiryDate: line.expiryDate,
      purchasePriceSnapshot: line.purchasePriceSnapshot || 0,
      quantity: line.quantity,
      returnedQty: 0,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      taxAmount: line.taxAmount,
      discount: 0,
      lineTotal: line.lineTotal,
    }));
    const savedItems = await SaleItem.insertMany(saleItemDocs, { session });

    if (customer && tender.creditAmount > 0) {
      const nextBalance = fromPaisa(toPaisa(customer.udharoBalance) + toPaisa(tender.creditAmount));
      customer.udharoBalance = nextBalance;
      await customer.save({ session });
      await CustomerLedger.create(
        [
          {
            pharmacyId,
            customerId: customer._id,
            entryType: 'credit_sale',
            amount: tender.creditAmount,
            balanceAfter: nextBalance,
            paymentMethod: tender.paymentMethod,
            referenceId: sale._id,
            notes: `Credit on ${invoiceNumber}`,
            actorId: soldBy,
          },
        ],
        { session },
      );
    }

    const totalUnits = roundQty(savedItems.reduce((s, i) => s + i.quantity, 0));
    await updateTodayReport(
      pharmacyId,
      {
        revenue: totals.totalAmount,
        cogs: totalCOGS,
        units: totalUnits,
        discount: totals.discount,
        sales: 1,
      },
      session,
    );

    const uniqueMedicineIds = [...new Set(items.filter((i) => i.medicineId && i.itemType !== 'service').map((i) => String(i.medicineId)))];
    for (const medicineId of uniqueMedicineIds) {
      await checkAndCreateAlerts(pharmacyId, medicineId, session);
    }

    if (!externalSession) await session.commitTransaction();
    return { sale, saleItems: savedItems };
  } catch (err) {
    if (!externalSession) await session.abortTransaction();
    throw err;
  } finally {
    if (!externalSession) session.endSession();
  }
}

async function voidSale(saleId, reason, pharmacyId, actorId = null) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const sale = await Sale.findOne({ _id: saleId, pharmacyId }).session(session);
    if (!sale) throw new BillingError('Sale not found', 404, 'SALE_NOT_FOUND');
    if (sale.isVoided) throw new BillingError('Sale already voided', 400, 'ALREADY_VOIDED');

    const items = await SaleItem.find({ saleId: sale._id }).session(session);

    for (const item of items) {
      if (item.itemType === 'service' || !item.batchId) continue;
      const qtyToRestore = roundQty(item.quantity - (item.returnedQty || 0));
      if (qtyToRestore <= 0) continue;
      const batch = await Batch.findOne({ _id: item.batchId, pharmacyId }).session(session);
      if (batch) {
        batch.quantity = roundQty(batch.quantity + qtyToRestore);
        if (batch.status === 'depleted') batch.status = 'active';
        await batch.save({ session });
      }
    }

    if (sale.customerId && sale.creditAmount > 0) {
      const customer = await Customer.findOne({ _id: sale.customerId, pharmacyId }).session(session);
      if (customer) {
        const nextBalance = Math.max(
          0,
          fromPaisa(toPaisa(customer.udharoBalance) - toPaisa(sale.creditAmount)),
        );
        customer.udharoBalance = nextBalance;
        await customer.save({ session });
        await CustomerLedger.create(
          [
            {
              pharmacyId,
              customerId: customer._id,
              entryType: 'void_reversal',
              amount: -sale.creditAmount,
              balanceAfter: nextBalance,
              paymentMethod: 'adjustment',
              referenceId: sale._id,
              notes: `Voided ${sale.invoiceNumber}: ${reason}`,
              actorId,
            },
          ],
          { session },
        );
      }
    }

    sale.isVoided = true;
    sale.voidReason = reason;
    sale.voidedAt = new Date();
    await sale.save({ session });

    const totalCOGS = fromPaisa(
      toPaisa(items.reduce((s, i) => s + i.purchasePriceSnapshot * i.quantity, 0)),
    );
    const totalUnits = roundQty(items.reduce((s, i) => s + i.quantity, 0));
    await updateTodayReport(
      pharmacyId,
      {
        revenue: -sale.totalAmount,
        cogs: -totalCOGS,
        units: -totalUnits,
        sales: -1,
      },
      session,
    );

    await session.commitTransaction();
    return sale;
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

module.exports = { processSale, voidSale, BillingError };
