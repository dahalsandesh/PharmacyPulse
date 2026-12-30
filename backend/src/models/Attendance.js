const mongoose = require('mongoose');
const { Schema } = mongoose;

const punchSchema = new Schema({
  at: { type: Date, required: true },
  lat: { type: Number, required: true },
  lng: { type: Number, required: true },
  accuracyMeters: { type: Number, default: 0 },
  distanceMeters: { type: Number, default: 0 },
  ip: { type: String, default: '' },
  deviceType: { type: String, default: '' },
  os: { type: String, default: '' },
  location: { type: String, default: '' },
  isMock: { type: Boolean, default: false },
  suspiciousFlags: { type: [String], default: [] },
  notes: { type: String, default: '', maxlength: 200 },
}, { _id: false });

const attendanceSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true, index: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  dateKey: { type: String, required: true }, // YYYY-MM-DD in Asia/Kathmandu
  monthKey: { type: String, required: true, index: true }, // YYYY-MM
  shiftName: { type: String, default: 'Flexible', trim: true, maxlength: 40 },
  status: {
    type: String,
    enum: ['present', 'late', 'half_day', 'absent', 'off_day', 'holiday'],
    default: 'present',
  },
  lateMinutes: { type: Number, default: 0 },
  workedMinutes: { type: Number, default: 0 },
  flagged: { type: Boolean, default: false },
  clockIn: { type: punchSchema, default: null },
  clockOut: { type: punchSchema, default: null },
}, { timestamps: true });

attendanceSchema.index({ pharmacyId: 1, userId: 1, dateKey: 1 }, { unique: true });
attendanceSchema.index({ pharmacyId: 1, monthKey: 1, dateKey: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
