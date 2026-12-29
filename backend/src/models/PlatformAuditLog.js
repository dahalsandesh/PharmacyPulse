const mongoose = require('mongoose');
const { Schema } = mongoose;

const deviceSchema = new Schema(
  {
    browser: { type: String, default: '' },
    os: { type: String, default: '' },
    deviceType: { type: String, default: '' },
    userAgent: { type: String, default: '' },
  },
  { _id: false },
);

const locationSchema = new Schema(
  {
    city: { type: String, default: '' },
    region: { type: String, default: '' },
    country: { type: String, default: '' },
    lat: { type: Number, default: null },
    lon: { type: Number, default: null },
    source: { type: String, default: '' },
  },
  { _id: false },
);

/**
 * SuperAdmin-only immutable audit log collection.
 * Never exposed to tenant pharmacy admins or staff.
 */
const platformAuditLogSchema = new Schema(
  {
    category: {
      type: String,
      enum: ['auth', 'impersonation', 'pharmacy', 'user', 'tenant_action'],
      required: true,
      index: true,
    },
    action: { type: String, required: true, trim: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    actorName: { type: String, default: '' },
    actorEmail: { type: String, default: '' },
    actorRole: { type: String, default: '' },
    targetPharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', default: null, index: true },
    targetPharmacyName: { type: String, default: '' },
    targetUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    targetEmail: { type: String, default: '' },
    details: { type: String, default: '' },
    status: { type: String, enum: ['success', 'failed'], default: 'success' },
    ip: { type: String, default: '' },
    device: { type: deviceSchema, default: () => ({}) },
    location: { type: locationSchema, default: () => ({}) },
  },
  { timestamps: true },
);

platformAuditLogSchema.index({ createdAt: -1 });
platformAuditLogSchema.index({ category: 1, createdAt: -1 });

module.exports = mongoose.model('PlatformAuditLog', platformAuditLogSchema);
