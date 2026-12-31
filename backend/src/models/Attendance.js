const mongoose = require('mongoose');
const { Schema } = mongoose;

const punch = { at: Date, lat: Number, lng: Number, accuracy: Number, distance: Number };

const attendanceSchema = new Schema({
  pharmacyId: { type: Schema.Types.ObjectId, ref: 'Pharmacy', required: true },
  userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  date: { type: String, required: true }, // YYYY-MM-DD, Nepal time
  clockIn: punch,
  clockOut: punch,
  isOpen: { type: Boolean, default: true },
}, { timestamps: true });

// Only one open shift per user, even if the button is tapped twice
attendanceSchema.index({ userId: 1 }, { unique: true, partialFilterExpression: { isOpen: true } });
attendanceSchema.index({ pharmacyId: 1, createdAt: -1 });

module.exports = mongoose.model('Attendance', attendanceSchema);
