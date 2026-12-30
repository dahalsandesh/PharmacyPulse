const mongoose = require('mongoose');
const { Schema } = mongoose;

const supplierLedgerSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  supplierId: { type: Schema.Types.ObjectId, ref: 'Supplier', required: true, index: true },
  batchId: { type: Schema.Types.ObjectId, ref: 'Batch', default: null },
  entryType: {
    type: String,
    enum: ['purchase_credit', 'payment', 'purchase_return', 'adjustment'],
    required: true,
  },
  // Positive increases payable balance; negative decreases payable balance
  amount: { type: Number, required: true },
  balanceAfter: { type: Number, required: true },
  paymentMethod: { type: String, default: '' },
  reference: { type: String, default: '', maxlength: 80 },
  notes: { type: String, default: '', maxlength: 200 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

supplierLedgerSchema.index({ pharmacyId: 1, supplierId: 1, createdAt: -1 });

module.exports = mongoose.model('SupplierLedger', supplierLedgerSchema);
