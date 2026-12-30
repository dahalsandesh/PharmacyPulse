const mongoose = require('mongoose');
const { Schema } = mongoose;

const prescriptionLogSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  saleId: { type: Schema.Types.ObjectId, ref: 'Sale', default: null },
  invoiceNumber: { type: String, default: '', trim: true },
  medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', default: null },
  medicineName: { type: String, required: true, trim: true },
  batchNumber: { type: String, default: '', trim: true },
  schedule: {
    type: String,
    enum: ['rx', 'antibiotic', 'narcotic', 'psychotropic'],
    default: 'rx',
  },
  quantityDispensed: { type: Number, required: true, min: 0.001 },
  patientName: { type: String, required: true, trim: true, maxlength: 100 },
  patientAge: { type: String, default: '', trim: true, maxlength: 20 },
  patientPhone: { type: String, default: '', trim: true, maxlength: 30 },
  patientAddress: { type: String, default: '', trim: true, maxlength: 160 },
  doctorName: { type: String, required: true, trim: true, maxlength: 100 },
  nmcNumber: { type: String, default: '', trim: true, maxlength: 40 },
  prescriptionDate: { type: Date, default: Date.now },
  attachmentUrl: { type: String, default: '', trim: true, maxlength: 1000 },
  attachmentName: { type: String, default: '', trim: true, maxlength: 120 },
  notes: { type: String, default: '', maxlength: 300 },
  dispensedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

prescriptionLogSchema.index({ pharmacyId: 1, prescriptionDate: -1 });

module.exports = mongoose.model('PrescriptionLog', prescriptionLogSchema);
