const express = require('express');
const router = express.Router();
const AppConfig = require('../models/AppConfig');

// Public lightweight endpoint so mobile apps can check for updates before sign-in
router.get('/version', async (req, res, next) => {
  try {
    const key = String(req.query.platform || 'mobile_android').trim();
    const cfg = await AppConfig.findOne({ key }).lean();
    res.json({
      success: true,
      data: cfg
        ? {
            platform: cfg.key,
            latestVersionCode: cfg.latestVersionCode,
            latestVersionName: cfg.latestVersionName,
            minSupportedVersionCode: cfg.minSupportedVersionCode,
            forceUpdate: Boolean(cfg.forceUpdate),
            downloadUrl: cfg.downloadUrl || '',
            releaseNotes: cfg.releaseNotes || '',
            updatedAt: cfg.updatedAt,
          }
        : {
            platform: key,
            latestVersionCode: 1,
            latestVersionName: '1.0.0',
            minSupportedVersionCode: 1,
            forceUpdate: false,
            downloadUrl: '',
            releaseNotes: '',
          },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
