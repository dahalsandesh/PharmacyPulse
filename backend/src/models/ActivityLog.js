const mongoose = require('mongoose');
const { Schema } = mongoose;

const activityLogSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  userName: { type: String, required: true },
  actorEmail: { type: String, default: '' },
  actorRole: { type: String, default: '' },
  category: {
    type: String,
    enum: ['auth', 'sale', 'delete', 'price_change', 'stock', 'damage', 'return', 'staff', 'settings', 'other'],
    default: 'other',
    index: true,
  },
  severity: {
    type: String,
    enum: ['low', 'medium', 'high'],
    default: 'low',
    index: true,
  },
  status: {
    type: String,
    enum: ['success', 'failed'],
    default: 'success',
  },
  method: { type: String, default: '' },
  path: { type: String, default: '' },
  action: { type: String, required: true },
  details: { type: String, default: '' },
  ip: { type: String, default: '' },
  device: {
    browser: { type: String, default: '' },
    os: { type: String, default: '' },
    deviceType: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  location: {
    city: { type: String, default: '' },
    region: { type: String, default: '' },
    country: { type: String, default: '' },
    lat: { type: Number, default: null },
    lon: { type: Number, default: null },
    source: { type: String, default: '' },
  },
}, { timestamps: true });

activityLogSchema.index({ pharmacyId: 1, createdAt: -1 });
activityLogSchema.index({ pharmacyId: 1, severity: 1, createdAt: -1 });
activityLogSchema.index({ pharmacyId: 1, category: 1, createdAt: -1 });

module.exports = mongoose.model('ActivityLog', activityLogSchema);
