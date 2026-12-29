const mongoose = require('mongoose');
const { Schema } = mongoose;

const saleSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  invoiceNumber: { type: String, required: true },
  billType: { type: String, enum: ['estimate', 'tax_invoice'], default: 'estimate' },
  saleDate: { type: Date, default: Date.now, index: true },
  paymentMethod: {
    type: String,
    enum: ['cash', 'esewa', 'khalti', 'qr', 'card', 'credit', 'split'],
    default: 'cash',
  },
  cashAmount: { type: Number, default: 0, min: 0 },
  digitalAmount: { type: Number, default: 0, min: 0 },
  creditAmount: { type: Number, default: 0, min: 0 },
  subtotal: { type: Number, default: 0 },
  taxAmount: { type: Number, default: 0 },
  vatEnabled: { type: Boolean, default: false },
  discount: { type: Number, default: 0, min: 0 },
  totalAmount: { type: Number, required: true, min: 0 },
  taxDisclaimer: { type: String, default: '' },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', default: null },
  customerName: { type: String, default: '', trim: true },
  customerPhone: { type: String, default: '', trim: true },
  estimateId: { type: Schema.Types.ObjectId, ref: 'Estimate', default: null },
  source: { type: String, enum: ['web_pos', 'mobile_pos', 'estimate_convert'], default: 'web_pos' },
  notes: { type: String, default: '' },
  prescriptionNote: { type: String, default: '' },
  isVoided: { type: Boolean, default: false },
  voidReason: { type: String },
  voidedAt: { type: Date },
  soldBy: { type: Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

// Unique invoice number per pharmacy tenant (never collides across tenants)
saleSchema.index({ pharmacyId: 1, invoiceNumber: 1 }, { unique: true });

module.exports = mongoose.model('Sale', saleSchema);
