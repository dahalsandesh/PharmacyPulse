const mongoose = require('mongoose');
const { Schema } = mongoose;

const shiftCloseSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  closedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  dateKey: { type: String, required: true, index: true }, // YYYY-MM-DD in Asia/Kathmandu
  shiftLabel: { type: String, default: 'Full Day', trim: true, maxlength: 40 },
  openingCash: { type: Number, default: 0, min: 0 },
  expectedCash: { type: Number, default: 0 },
  countedCash: { type: Number, required: true, min: 0 },
  discrepancy: { type: Number, default: 0 }, // countedCash - expectedCash
  salesCount: { type: Number, default: 0 },
  voidedCount: { type: Number, default: 0 },
  totalSalesAmount: { type: Number, default: 0 },
  totalDiscounts: { type: Number, default: 0 },
  totalReturns: { type: Number, default: 0 },
  breakdown: {
    cash: { type: Number, default: 0 },
    esewa: { type: Number, default: 0 },
    khalti: { type: Number, default: 0 },
    qr: { type: Number, default: 0 },
    card: { type: Number, default: 0 },
    credit: { type: Number, default: 0 },
  },
  notes: { type: String, default: '', maxlength: 300 },
}, { timestamps: true });

shiftCloseSchema.index({ pharmacyId: 1, dateKey: -1, createdAt: -1 });

module.exports = mongoose.model('ShiftClose', shiftCloseSchema);
