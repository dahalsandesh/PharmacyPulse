/**
 * Safe CSV export endpoints with UTF-8 BOM (Excel opens Nepali Unicode cleanly)
 * and formula-injection neutralization (=, +, -, @ prefixes).
 */
const express = require('express');
const router = express.Router();
const Sale = require('../models/Sale');
const Customer = require('../models/Customer');
const Supplier = require('../models/Supplier');
const Attendance = require('../models/Attendance');
const PrescriptionLog = require('../models/PrescriptionLog');
const { getAllMedicinesWithStock } = require('../services/stockLevel.service');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.use(authenticate, authorize('admin', 'manager'), checkSubscription);

function csvCell(value) {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers, rows) {
  const head = headers.map(csvCell).join(',');
  const body = rows.map((r) => r.map(csvCell).join(',')).join('\n');
  return `\uFEFF${head}\n${body}\n`;
}

router.get('/:type', async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const type = String(req.params.type || '').toLowerCase();
    let csv = '';
    let filename = `pharmacypulse-${type}.csv`;

    if (type === 'sales') {
      const sales = await Sale.find({ pharmacyId }).sort({ saleDate: -1 }).limit(2000).lean();
      csv = toCsv(
        ['Bill No', 'Date', 'Customer', 'Payment', 'Subtotal', 'Discount', 'VAT', 'Total', 'Status'],
        sales.map((s) => [
          s.invoiceNumber,
          new Date(s.saleDate).toISOString(),
          s.customerName || 'Walk-in',
          s.paymentMethod,
          s.subtotal,
          s.discount,
          s.taxAmount || 0,
          s.totalAmount,
          s.isVoided ? 'VOIDED' : 'COMPLETED',
        ]),
      );
    } else if (type === 'medicines') {
      const meds = await getAllMedicinesWithStock(pharmacyId, {});
      csv = toCsv(
        ['Name', 'Generic', 'Category', 'Barcode', 'Schedule', 'Unit', 'Pack Size', 'Stock', 'Selling Price', 'Nearest Expiry'],
        meds.map((m) => [
          m.name,
          m.genericName || '',
          m.category || '',
          m.barcode || '',
          m.schedule || 'none',
          m.unit || '',
          m.packSize || 1,
          m.currentStock || 0,
          m.sellingPrice || 0,
          m.nearestExpiry ? new Date(m.nearestExpiry).toISOString().slice(0, 10) : '',
        ]),
      );
    } else if (type === 'customers') {
      const list = await Customer.find({ pharmacyId }).sort({ name: 1 }).lean();
      csv = toCsv(
        ['Name', 'Phone', 'Address', 'Udharo Due'],
        list.map((c) => [c.name, c.phone || '', c.address || '', c.udharoBalance || 0]),
      );
    } else if (type === 'suppliers') {
      const list = await Supplier.find({ pharmacyId }).sort({ name: 1 }).lean();
      csv = toCsv(
        ['Name', 'Contact', 'Phone', 'Address', 'PAN', 'Payable Balance'],
        list.map((s) => [s.name, s.contactPerson || '', s.phone || '', s.address || '', s.pan || '', s.payableBalance || 0]),
      );
    } else if (type === 'attendance') {
      const list = await Attendance.find({ pharmacyId }).populate('userId', 'name role').sort({ dateKey: -1 }).limit(2000).lean();
      csv = toCsv(
        ['Date', 'Staff', 'Role', 'Shift', 'Status', 'Worked Minutes', 'Clock In Dist (m)', 'Flagged'],
        list.map((r) => [
          r.dateKey,
          r.userId?.name || '',
          r.userId?.role || '',
          r.shiftName || 'Flexible',
          r.status,
          r.workedMinutes || 0,
          r.clockIn?.distanceMeters ?? '',
          r.flagged ? 'YES' : 'NO',
        ]),
      );
    } else if (type === 'prescriptions') {
      const list = await PrescriptionLog.find({ pharmacyId }).sort({ prescriptionDate: -1 }).limit(2000).lean();
      csv = toCsv(
        ['Date', 'Medicine', 'Batch', 'Schedule', 'Qty', 'Patient', 'Phone', 'Doctor', 'NMC No', 'Bill No'],
        list.map((p) => [
          new Date(p.prescriptionDate).toISOString().slice(0, 10),
          p.medicineName,
          p.batchNumber || '',
          p.schedule,
          p.quantityDispensed,
          p.patientName,
          p.patientPhone || '',
          p.doctorName,
          p.nmcNumber || '',
          p.invoiceNumber || '',
        ]),
      );
    } else {
      return res.status(400).json({ success: false, message: 'Unsupported export type' });
    }

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

module.exports = { router, csvCell };
