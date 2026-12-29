const mongoose = require('mongoose');

const schema = new mongoose.Schema({
  pharmacyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Pharmacy', index: true },
  userName: String,
  action: String,
  details: String,
}, { timestamps: true });

module.exports = mongoose.model('ActivityLog', schema);
