const mongoose = require('mongoose');
const { Schema } = mongoose;

const DEFAULT_ESTIMATE_DISCLAIMER =
  'Estimate bill only — not an IRD-registered VAT/tax invoice.';

const pharmacySchema = new Schema({
  name: { type: String, required: true, trim: true },
  address: { type: String, trim: true },
  phone: { type: String, trim: true },
  email: { type: String, lowercase: true, trim: true },
  ownerName: { type: String, trim: true },
  subscription: {
    plan: { type: String, enum: ['free', 'basic', 'premium'], default: 'free' },
    startDate: { type: Date, default: Date.now },
    endDate: { type: Date },
    isActive: { type: Boolean, default: true },
  },
  branding: {
    address: { type: String, trim: true, maxlength: 120 },
    phone: { type: String, trim: true, maxlength: 30 },
    pan: { type: String, trim: true, maxlength: 20 },
    appName: { type: String, trim: true, maxlength: 40 },
    logo: { type: String, maxlength: 300000 },
    primary: { type: String, match: /^#[0-9a-fA-F]{6}$/ },
    sidebar: { type: String, match: /^#[0-9a-fA-F]{6}$/ },
  },
  billingSettings: {
    // Non-IRD default: false means Estimate / Internal Slip with disclaimer
    vatEnabled: { type: Boolean, default: false },
    currency: { type: String, default: 'NPR', trim: true, maxlength: 8 },
    estimateDisclaimer: {
      type: String,
      default: DEFAULT_ESTIMATE_DISCLAIMER,
      trim: true,
      maxlength: 220,
    },
    receiptFooter: {
      type: String,
      default: 'Thank you for visiting! Get well soon.',
      trim: true,
      maxlength: 200,
    },
    qrProviderLabel: { type: String, default: 'Fonepay / NepalQR', trim: true, maxlength: 40 },
    qrMerchantCode: { type: String, default: '', trim: true, maxlength: 512 },
    bankAccountName: { type: String, default: '', trim: true, maxlength: 80 },
    bankAccountNumber: { type: String, default: '', trim: true, maxlength: 60 },
    qrAutoFillRemarks: { type: Boolean, default: true },
    useBsDates: { type: Boolean, default: true },
    allowPriceOverride: { type: Boolean, default: false },
  },
  nextInvoiceSeq: { type: Number, default: 1 },
  nextEstimateSeq: { type: Number, default: 1 },
  lastExpiryCheck: { type: Date },
  lastLowStockCheck: { type: Date },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Pharmacy', pharmacySchema);
