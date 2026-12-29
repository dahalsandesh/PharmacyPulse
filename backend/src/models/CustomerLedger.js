const mongoose = require('mongoose');
const { Schema } = mongoose;

const customerLedgerSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  customerId: { type: Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  entryType: {
    type: String,
    enum: ['credit_sale', 'settlement', 'void_reversal', 'return_reversal'],
    required: true,
  },
  amount: { type: Number, required: true }, // positive increases due, negative decreases due
  balanceAfter: { type: Number, required: true, min: 0 },
  paymentMethod: {
    type: String,
    enum: ['cash', 'esewa', 'khalti', 'qr', 'card', 'credit', 'split', 'adjustment'],
    default: 'cash',
  },
  referenceId: { type: Schema.Types.ObjectId, default: null },
  notes: { type: String, default: '', trim: true, maxlength: 240 },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

customerLedgerSchema.index({ pharmacyId: 1, customerId: 1, createdAt: -1 });

module.exports = mongoose.model('CustomerLedger', customerLedgerSchema);
