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
    esewaId: { type: String, default: '', trim: true, maxlength: 40 },
    esewaQrImage: { type: String, default: '', maxlength: 300000 },
    khaltiId: { type: String, default: '', trim: true, maxlength: 40 },
    khaltiQrImage: { type: String, default: '', maxlength: 300000 },
    showQrOnBill: { type: Boolean, default: true },
    showPanOnBill: { type: Boolean, default: false },
    qrAutoFillRemarks: { type: Boolean, default: true },
    useBsDates: { type: Boolean, default: true },
    allowPriceOverride: { type: Boolean, default: false },
    // Pharmacy-controlled expiry alert windows (days before expiry)
    expiryWarningDays: { type: Number, default: 30, min: 7, max: 180 },
    expiryLookaheadDays: { type: Number, default: 90, min: 15, max: 365 },
  },
  // SuperAdmin-controlled feature entitlements (keeps UI simple/abstract per pharmacy)
  features: {
    enableLooseDispensing: { type: Boolean, default: true },
    enableServices: { type: Boolean, default: false },
    enableEstimates: { type: Boolean, default: true },
    enableUdharo: { type: Boolean, default: true },
    enableQrPayment: { type: Boolean, default: true },
    enableBarcodeScanner: { type: Boolean, default: true },
    enableRolePreview: { type: Boolean, default: true },
    // Off by default: only premium/white-label tenants may override platform logo/colors
    enableWhiteLabel: { type: Boolean, default: false },
    enableAttendance: { type: Boolean, default: false },
    enableDdaRegister: { type: Boolean, default: false },
  },
  attendanceSettings: {
    officeName: { type: String, default: 'Main Branch', trim: true, maxlength: 80 },
    latitude: { type: Number, default: null },
    longitude: { type: Number, default: null },
    radiusMeters: { type: Number, default: 50, min: 20, max: 500 },
    maxAccuracyMeters: { type: Number, default: 120, min: 30, max: 500 },
    // 'flexible' = open hours (no false Late penalties); 'shifts' = named shifts (supports 24hr & night)
    shiftMode: { type: String, enum: ['flexible', 'shifts'], default: 'flexible' },
    shiftStart: { type: String, default: '09:00', trim: true },
    shiftEnd: { type: String, default: '19:00', trim: true },
    graceMinutes: { type: Number, default: 15, min: 0, max: 120 },
    shifts: {
      type: [{
        id: { type: String, required: true, trim: true, maxlength: 40 },
        name: { type: String, required: true, trim: true, maxlength: 40 },
        start: { type: String, required: true, trim: true }, // HH:mm
        end: { type: String, required: true, trim: true },   // HH:mm
        graceMinutes: { type: Number, default: 15, min: 0, max: 120 },
        overnight: { type: Boolean, default: false },
      }],
      default: [],
    },
    weeklyOffDays: { type: [Number], default: [6] }, // 6 = Saturday (Nepal)
    holidays: {
      type: [{
        date: { type: String, required: true }, // YYYY-MM-DD
        name: { type: String, required: true, trim: true, maxlength: 80 },
      }],
      default: [],
    },
    allowedWifiIp: { type: String, default: '', trim: true, maxlength: 64 },
    requireStrictIp: { type: Boolean, default: false },
  },
  // Admin's personal simple-mode visibility preferences (subset of SuperAdmin entitlements)
  uiPreferences: {
    showServices: { type: Boolean, default: true },
    showEstimates: { type: Boolean, default: true },
    showUdharo: { type: Boolean, default: true },
    showLooseDispensing: { type: Boolean, default: true },
  },
  nextInvoiceSeq: { type: Number, default: 1 },
  nextEstimateSeq: { type: Number, default: 1 },
  lastExpiryCheck: { type: Date },
  lastLowStockCheck: { type: Date },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Pharmacy', pharmacySchema);
