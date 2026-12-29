const mongoose = require('mongoose');
const { Schema } = mongoose;

const estimateItemSchema = new Schema({
  itemType: { type: String, enum: ['medicine', 'service'], default: 'medicine' },
  medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', default: null },
  serviceId: { type: Schema.Types.ObjectId, ref: 'ServiceItem', default: null },
  medicineName: { type: String, required: true },
  unit: { type: String, default: 'tablet' },
  quantity: { type: Number, required: true, min: 0.001 },
  unitPrice: { type: Number, required: true, min: 0 },
  taxRate: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  lineTotal: { type: Number, required: true, min: 0 },
}, { _id: false });

const estimateSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  estimateNumber: { type: String, required: true },
  status: {
    type: String,
    enum: ['draft', 'converted', 'cancelled'],
    default: 'draft',
    index: true,
  },
  items: { type: [estimateItemSchema], required: true },
  subtotal: { type: Number, required: true, min: 0 },
  discount: { type: Number, default: 0, min: 0 },
  taxAmount: { type: Number, default: 0, min: 0 },
  vatEnabled: { type: Boolean, default: false },
  totalAmount: { type: Number, required: true, min: 0 },
  taxDisclaimer: { type: String, required: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
  customerName: { type: String, default: '', trim: true },
  customerPhone: { type: String, default: '', trim: true },
  notes: { type: String, default: '', trim: true, maxlength: 400 },
  validUntil: { type: Date, default: null },
  convertedSaleId: { type: Schema.Types.ObjectId, ref: 'Sale', default: null },
  convertedAt: { type: Date, default: null },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

estimateSchema.index({ pharmacyId: 1, estimateNumber: 1 }, { unique: true });

module.exports = mongoose.model('Estimate', estimateSchema);
