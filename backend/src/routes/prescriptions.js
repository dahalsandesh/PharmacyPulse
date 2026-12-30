const express = require('express');
const router = express.Router();
const PrescriptionLog = require('../models/PrescriptionLog');
const { authenticate, checkSubscription } = require('../middleware/auth');
const { sanitizeAttachmentUrl } = require('../services/storage.service');

router.use(authenticate, checkSubscription);

function ensureEnabled(req, res) {
  if (!req.pharmacy?.features?.enableDdaRegister) {
    res.status(403).json({
      success: false,
      message: 'DDA Prescription Register is not enabled for this pharmacy.',
    });
    return false;
  }
  return true;
}

// GET /api/prescriptions
router.get('/', async (req, res, next) => {
  try {
    if (!ensureEnabled(req, res)) return;
    const filter = { pharmacyId: req.user.pharmacyId };
    if (req.query.schedule && req.query.schedule !== 'all') {
      filter.schedule = String(req.query.schedule);
    }
    if (req.query.search && String(req.query.search).trim()) {
      const escaped = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { medicineName: { $regex: escaped, $options: 'i' } },
        { patientName: { $regex: escaped, $options: 'i' } },
        { doctorName: { $regex: escaped, $options: 'i' } },
        { nmcNumber: { $regex: escaped, $options: 'i' } },
        { invoiceNumber: { $regex: escaped, $options: 'i' } },
      ];
    }

    const records = await PrescriptionLog.find(filter)
      .populate('dispensedBy', 'name')
      .sort({ prescriptionDate: -1, createdAt: -1 })
      .limit(200)
      .lean();

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
});

// POST /api/prescriptions
router.post('/', async (req, res, next) => {
  try {
    if (!ensureEnabled(req, res)) return;
    const {
      medicineId = null,
      medicineName,
      batchNumber = '',
      schedule = 'rx',
      quantityDispensed,
      patientName,
      patientAge = '',
      patientPhone = '',
      patientAddress = '',
      doctorName,
      nmcNumber = '',
      invoiceNumber = '',
      prescriptionDate,
      attachmentUrl = '',
      attachmentName = '',
      notes = '',
    } = req.body || {};

    if (!medicineName || !patientName || !doctorName || !(Number(quantityDispensed) > 0)) {
      return res.status(400).json({
        success: false,
        message: 'Medicine, patient name, doctor name, and quantity are required.',
      });
    }

    const safeAttachmentUrl = sanitizeAttachmentUrl(attachmentUrl);
    if (attachmentUrl && !safeAttachmentUrl) {
      return res.status(400).json({
        success: false,
        message: 'Attachment URL must be a valid https:// URL.',
      });
    }

    const record = await PrescriptionLog.create({
      pharmacyId: req.user.pharmacyId,
      medicineId: medicineId || null,
      medicineName: String(medicineName).trim(),
      batchNumber: String(batchNumber || '').trim().toUpperCase(),
      schedule: ['rx', 'antibiotic', 'narcotic', 'psychotropic'].includes(schedule) ? schedule : 'rx',
      quantityDispensed: Number(quantityDispensed),
      patientName: String(patientName).trim(),
      patientAge: String(patientAge || '').trim(),
      patientPhone: String(patientPhone || '').trim(),
      patientAddress: String(patientAddress || '').trim(),
      doctorName: String(doctorName).trim(),
      nmcNumber: String(nmcNumber || '').trim(),
      invoiceNumber: String(invoiceNumber || '').trim(),
      prescriptionDate: prescriptionDate ? new Date(prescriptionDate) : new Date(),
      attachmentUrl: safeAttachmentUrl,
      attachmentName: safeAttachmentUrl ? String(attachmentName || '').trim().slice(0, 120) : '',
      notes: String(notes || '').trim(),
      dispensedBy: req.user._id,
    });

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
