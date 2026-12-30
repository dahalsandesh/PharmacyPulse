const express = require('express');
const router = express.Router();
const { authenticate, checkSubscription } = require('../middleware/auth');
const { getR2Config, uploadDataUrlToR2 } = require('../services/storage.service');

router.use(authenticate, checkSubscription);

// GET /api/uploads/status — Reports whether R2 is configured (never exposes secret keys)
router.get('/status', (req, res) => {
  const cfg = getR2Config();
  res.json({
    success: true,
    data: {
      configured: cfg.configured,
      bucket: cfg.bucket,
      prefix: cfg.prefix,
    },
  });
});

// POST /api/uploads/image — Upload image/PDF data URL to Cloudflare R2 under pharmacypulse/<pharmacyId>/<folder>/
router.post('/image', async (req, res, next) => {
  try {
    const { dataUrl, folder = 'general' } = req.body || {};
    const result = await uploadDataUrlToR2(dataUrl, {
      pharmacyId: req.user.pharmacyId,
      folder: String(folder || 'general'),
    });
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
});

module.exports = router;
