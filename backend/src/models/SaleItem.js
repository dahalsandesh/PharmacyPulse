const mongoose = require('mongoose');
const { Schema } = mongoose;

const saleItemSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: false, index: true },
  saleId: { type: Schema.Types.ObjectId, ref: 'Sale', required: true, index: true },
  itemType: { type: String, enum: ['medicine', 'service'], default: 'medicine' },
  batchId: { type: Schema.Types.ObjectId, ref: 'Batch', default: null },
  medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', default: null },
  serviceId: { type: Schema.Types.ObjectId, ref: 'ServiceItem', default: null },
  // Denormalized at time of sale — intentional, for receipt permanence
  medicineName: { type: String },
  batchNumber: { type: String },
  expiryDate: { type: Date },
  purchasePriceSnapshot: { type: Number, default: 0 },
  quantity: { type: Number, required: true, min: 0.001 },
  returnedQty: { type: Number, default: 0, min: 0 },
  unitPrice: { type: Number, required: true },
  taxRate: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  discount: { type: Number, default: 0 },
  lineTotal: { type: Number, required: true },
}, { timestamps: true });

saleItemSchema.index({ pharmacyId: 1, createdAt: -1 });

module.exports = mongoose.model('SaleItem', saleItemSchema);
