const mongoose = require('mongoose');
const { Schema } = mongoose;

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
  location: { lat: Number, lng: Number },
  lastExpiryCheck: { type: Date },
  lastLowStockCheck: { type: Date },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

module.exports = mongoose.model('Pharmacy', pharmacySchema);
