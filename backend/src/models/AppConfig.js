const mongoose = require('mongoose');
const { Schema } = mongoose;

const appConfigSchema = new Schema({
  key: { type: String, required: true, unique: true, default: 'mobile_android' },
  latestVersionCode: { type: Number, default: 1, min: 1 },
  latestVersionName: { type: String, default: '1.0.0', trim: true, maxlength: 32 },
  minSupportedVersionCode: { type: Number, default: 1, min: 1 },
  forceUpdate: { type: Boolean, default: false },
  downloadUrl: { type: String, default: '', trim: true, maxlength: 512 },
  releaseNotes: { type: String, default: '', trim: true, maxlength: 1000 },
  updatedBy: { type: Schema.Types.ObjectId, ref: 'User', default: null },
}, { timestamps: true });

module.exports = mongoose.model('AppConfig', appConfigSchema);
