const mongoose = require('mongoose');
const { Schema } = mongoose;

const batchSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  medicineId: { type: Schema.Types.ObjectId, ref: 'Medicine', required: true, index: true },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier' },
  batchNumber: { type: String, trim: true },
  expiryDate: { type: Date, required: true, index: true },
  purchaseDate: { type: Date, default: Date.now },
  purchasePrice: { type: Number, required: true, min: 0 },
  sellingPrice: { type: Number, min: 0 },
  mrp: { type: Number, min: 0, default: null },
  bonusQuantity: { type: Number, default: 0, min: 0 },
  tradeDiscountPct: { type: Number, default: 0, min: 0, max: 100 },
  purchasePaymentType: { type: String, enum: ['cash', 'credit'], default: 'cash' },
  supplierInvoiceNo: { type: String, default: '', trim: true, maxlength: 60 },
  invoiceAttachmentUrl: { type: String, default: '', trim: true, maxlength: 1000 },
  initialQuantity: { type: Number, required: true, min: 0.001 },
  quantity: { type: Number, required: true, min: 0 },
  status: {
    type: String,
    enum: ['active', 'depleted', 'expired', 'damaged'],
    default: 'active',
    index: true,
  },
  notes: { type: String },
}, { timestamps: true });

batchSchema.index({ pharmacyId: 1, medicineId: 1, status: 1, expiryDate: 1 });

module.exports = mongoose.model('Batch', batchSchema);
