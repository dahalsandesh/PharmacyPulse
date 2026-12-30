const mongoose = require('mongoose');
const { Schema } = mongoose;

const medicineSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  name: { type: String, required: true, trim: true },
  barcode: { type: String, trim: true },
  genericName: { type: String, trim: true },
  category: { type: String, default: 'other', trim: true },
  type: { type: String, default: 'tablet', trim: true },
  manufacturer: { type: String, trim: true },
  image: { type: String, trim: true },
  unit: { type: String, default: 'tablet', trim: true },
  packSize: { type: Number, default: 1, min: 1 },
  sellingPrice: { type: Number, default: 0, min: 0 },
  schedule: {
    type: String,
    enum: ['none', 'rx', 'antibiotic', 'narcotic', 'psychotropic'],
    default: 'none',
  },
  taxExempt: { type: Boolean, default: undefined },
  lowStockThreshold: { type: Number, required: true, default: 10 },
  highStockThreshold: { type: Number, default: 500 },
  isActive: { type: Boolean, default: true },
  notes: { type: String },
}, { timestamps: true });

medicineSchema.index({ pharmacyId: 1, name: 'text', genericName: 'text' });
medicineSchema.index({ pharmacyId: 1, barcode: 1 });

module.exports = mongoose.model('Medicine', medicineSchema);
