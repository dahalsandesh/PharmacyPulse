/**
 * Estimate Billing lifecycle service (non-IRD quote / estimate slip workflow).
 *
 * Estimates NEVER deduct inventory or affect DailyReport revenue until explicitly
 * converted into a finalized sale inside a MongoDB transaction (single conversion only).
 */
const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Estimate = require('../models/Estimate');
const Medicine = require('../models/Medicine');
const Pharmacy = require('../models/Pharmacy');
const {
  computeBillTotals,
  formatBillNumber,
  getBillingSettings,
} = require('./billing.service');
const { BillingError, processSale } = require('./fifo.service');

async function createEstimate({
  pharmacyId,
  items,
  discount = 0,
  customerId = null,
  customerName = '',
  customerPhone = '',
  notes = '',
  validDays = 7,
  createdBy = null,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new BillingError('At least one item is required for an estimate', 400, 'EMPTY_ESTIMATE');
  }

  const pharmacy = await Pharmacy.findOneAndUpdate(
    { _id: pharmacyId },
    { $inc: { nextEstimateSeq: 1 } },
    { new: false },
  );
  if (!pharmacy) {
    throw new BillingError('Pharmacy not found', 404, 'PHARMACY_NOT_FOUND');
  }

  const billing = getBillingSettings(pharmacy);
  let customer = null;
  if (customerId) {
    customer = await Customer.findOne({ _id: customerId, pharmacyId });
    if (!customer) {
      throw new BillingError('Customer not found in this pharmacy', 404, 'CUSTOMER_NOT_FOUND');
    }
  }

  const resolvedLines = [];
  for (const item of items) {
    const medicine = await Medicine.findOne({ _id: item.medicineId, pharmacyId });
    if (!medicine) {
      throw new BillingError('Medicine not found in this pharmacy', 404, 'MEDICINE_NOT_FOUND');
    }
    resolvedLines.push({
      medicineId: medicine._id,
      medicineName: medicine.name,
      category: medicine.category,
      taxExempt: medicine.taxExempt,
      unit: medicine.unit || 'tablet',
      quantity: item.quantity,
      unitPrice: Number(medicine.sellingPrice || 0),
    });
  }

  let totals;
  try {
    totals = computeBillTotals({
      items: resolvedLines,
      discount,
      vatEnabled: billing.vatEnabled,
    });
  } catch (err) {
    throw new BillingError(err.message, 400, 'INVALID_ESTIMATE');
  }

  const seq = pharmacy.nextEstimateSeq || 1;
  const estimateNumber = formatBillNumber('EST', seq);
  const validUntil = new Date(Date.now() + Math.max(1, Number(validDays) || 7) * 86400000);

  return Estimate.create({
    pharmacyId,
    estimateNumber,
    status: 'draft',
    items: totals.items.map((line) => ({
      medicineId: line.medicineId,
      medicineName: line.medicineName,
      unit: line.unit,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      taxRate: line.taxRate,
      taxAmount: line.taxAmount,
      lineTotal: line.lineTotal,
    })),
    subtotal: totals.subtotal,
    discount: totals.discount,
    taxAmount: totals.taxAmount,
    vatEnabled: billing.vatEnabled,
    totalAmount: totals.totalAmount,
    taxDisclaimer: billing.estimateDisclaimer,
    customerId: customer?._id || null,
    customerName: customer?.name || String(customerName || '').trim(),
    customerPhone: customer?.phone || String(customerPhone || '').trim(),
    notes: String(notes || '').trim(),
    validUntil,
    createdBy,
  });
}

async function convertEstimateToSale({
  estimateId,
  pharmacyId,
  actorId,
  paymentMethod = 'cash',
  cashAmount,
  digitalAmount,
  creditAmount,
  customerId,
  notes,
}) {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const estimate = await Estimate.findOne({ _id: estimateId, pharmacyId }).session(session);
    if (!estimate) {
      throw new BillingError('Estimate not found', 404, 'ESTIMATE_NOT_FOUND');
    }
    if (estimate.status === 'converted') {
      throw new BillingError('Estimate has already been converted to a sale', 400, 'ALREADY_CONVERTED');
    }
    if (estimate.status === 'cancelled') {
      throw new BillingError('Cannot convert a cancelled estimate', 400, 'ESTIMATE_CANCELLED');
    }

    const result = await processSale(
      pharmacyId,
      estimate.items.map((i) => ({ medicineId: i.medicineId, quantity: i.quantity })),
      paymentMethod,
      estimate.discount,
      actorId,
      notes !== undefined ? notes : estimate.notes || `Converted from ${estimate.estimateNumber}`,
      {
        session,
        customerId: customerId || estimate.customerId || null,
        customerName: estimate.customerName,
        customerPhone: estimate.customerPhone,
        cashAmount,
        digitalAmount,
        creditAmount,
        estimateId: estimate._id,
        source: 'estimate_convert',
      },
    );

    estimate.status = 'converted';
    estimate.convertedSaleId = result.sale._id;
    estimate.convertedAt = new Date();
    await estimate.save({ session });

    await session.commitTransaction();
    return { estimate, sale: result.sale, saleItems: result.saleItems };
  } catch (err) {
    await session.abortTransaction();
    throw err;
  } finally {
    session.endSession();
  }
}

async function cancelEstimate(estimateId, pharmacyId) {
  const estimate = await Estimate.findOne({ _id: estimateId, pharmacyId });
  if (!estimate) {
    throw new BillingError('Estimate not found', 404, 'ESTIMATE_NOT_FOUND');
  }
  if (estimate.status === 'converted') {
    throw new BillingError('Cannot cancel an already converted estimate', 400, 'ALREADY_CONVERTED');
  }
  estimate.status = 'cancelled';
  await estimate.save();
  return estimate;
}

module.exports = { createEstimate, convertEstimateToSale, cancelEstimate };
