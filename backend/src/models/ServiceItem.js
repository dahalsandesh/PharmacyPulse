const mongoose = require('mongoose');
const { Schema } = mongoose;

/**
 * Non-inventory clinic / pharmacy service charges (e.g. Dressing, Injection,
 * BP Check, Sugar Test, Nebulizer, Doctor Consultation Fee).
 */
const serviceItemSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  category: {
    type: String,
    enum: ['dressing', 'injection', 'consultation', 'lab', 'procedure', 'delivery', 'other'],
    default: 'other',
  },
  price: { type: Number, required: true, min: 0 },
  taxExempt: { type: Boolean, default: true },
  isActive: { type: Boolean, default: true },
  notes: { type: String, default: '', trim: true, maxlength: 200 },
}, { timestamps: true });

serviceItemSchema.index({ pharmacyId: 1, name: 1 });

module.exports = mongoose.model('ServiceItem', serviceItemSchema);
