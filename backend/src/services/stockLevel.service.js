const Batch = require('../models/Batch');
const Medicine = require('../models/Medicine');
const { startOfTodayNepal } = require('../utils/dates');

function getStockStatus(currentStock, medicine) {
  const lo = medicine.lowStockThreshold || 10;
  const hi = medicine.highStockThreshold || 500;
  if (currentStock === 0) return { status: 'out_of_stock', color: 'red', label: 'Out of stock' };
  if (currentStock < lo * 0.5) return { status: 'critical', color: 'red', label: 'Critical' };
  if (currentStock < lo) return { status: 'low', color: 'amber', label: 'Low stock' };
  if (currentStock > hi * 2) return { status: 'overstock', color: 'purple', label: 'Overstock' };
  if (currentStock > hi) return { status: 'high', color: 'blue', label: 'High stock' };
  return { status: 'normal', color: 'green', label: 'Normal' };
}

function summarizeBatches(batches, medicine, todayStart) {
  const validBatches = batches.filter(
    (b) => !b.expiryDate || new Date(b.expiryDate).getTime() >= todayStart.getTime(),
  );
  const expiredStock = batches
    .filter((b) => b.expiryDate && new Date(b.expiryDate).getTime() < todayStart.getTime())
    .reduce((sum, b) => sum + b.quantity, 0);

  const currentStock = validBatches.reduce((sum, b) => sum + b.quantity, 0);
  const totalPurchaseValue = validBatches.reduce((sum, b) => sum + b.purchasePrice * b.quantity, 0);
  const avgPurchasePrice = currentStock > 0 ? totalPurchaseValue / currentStock : 0;
  const nearestExpiry = validBatches.length > 0 ? validBatches[0].expiryDate : null;
  const stockStatus = getStockStatus(currentStock, medicine);

  return {
    currentStock,
    expiredStock,
    totalQuantity: currentStock,
    avgPurchasePrice,
    nearestExpiry,
    stockStatus,
  };
}

async function getMedicineWithStock(medicineId, pharmacyId = null) {
  const filter = pharmacyId ? { _id: medicineId, pharmacyId } : { _id: medicineId };
  const medicine = await Medicine.findOne(filter);
  if (!medicine) return null;

  const batches = await Batch.find({
    medicineId: medicine._id,
    pharmacyId: medicine.pharmacyId,
    status: 'active',
    quantity: { $gt: 0 },
  }).sort({ expiryDate: 1 });

  const todayStart = startOfTodayNepal();
  const summary = summarizeBatches(batches, medicine, todayStart);

  return {
    ...medicine.toObject(),
    ...summary,
    activeBatches: batches,
  };
}

async function getAllMedicinesWithStock(pharmacyId, filters = {}) {
  const query = { pharmacyId, isActive: true };

  if (filters.search) {
    const escaped = String(filters.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    query.$or = [
      { name: { $regex: escaped, $options: 'i' } },
      { genericName: { $regex: escaped, $options: 'i' } },
      { barcode: filters.search },
    ];
  }
  if (filters.category) {
    query.category = filters.category;
  }

  const medicines = await Medicine.find(query).sort({ name: 1 });
  const todayStart = startOfTodayNepal();

  const results = await Promise.all(
    medicines.map(async (med) => {
      const batches = await Batch.find({
        pharmacyId,
        medicineId: med._id,
        status: 'active',
        quantity: { $gt: 0 },
      }).sort({ expiryDate: 1 });

      return {
        ...med.toObject(),
        ...summarizeBatches(batches, med, todayStart),
      };
    }),
  );

  if (filters.stockStatus) {
    const ninetyDaysMs = 90 * 24 * 60 * 60 * 1000;
    const cutoff = todayStart.getTime() + ninetyDaysMs;
    return results.filter((r) => {
      if (filters.stockStatus === 'low') {
        return ['low', 'critical', 'out_of_stock'].includes(r.stockStatus.status);
      }
      if (filters.stockStatus === 'overstock') {
        return ['overstock', 'high'].includes(r.stockStatus.status);
      }
      if (filters.stockStatus === 'expiring') {
        if (r.expiredStock > 0) return true;
        return r.nearestExpiry && new Date(r.nearestExpiry).getTime() <= cutoff;
      }
      return r.stockStatus.status === filters.stockStatus;
    });
  }

  return results;
}

module.exports = { getStockStatus, getMedicineWithStock, getAllMedicinesWithStock };
