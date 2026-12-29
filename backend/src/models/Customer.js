const mongoose = require('mongoose');
const { Schema } = mongoose;

const customerSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  phone: { type: String, required: true, trim: true, maxlength: 30 },
  address: { type: String, default: '', trim: true, maxlength: 180 },
  notes: { type: String, default: '', trim: true, maxlength: 300 },
  udharoBalance: { type: Number, default: 0, min: 0 },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

customerSchema.index({ pharmacyId: 1, phone: 1 });
customerSchema.index({ pharmacyId: 1, name: 1 });

module.exports = mongoose.model('Customer', customerSchema);
