const express = require('express');
const router = express.Router();
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');
const {
  getR2Config,
  uploadDataUrlToR2,
  deleteFromR2,
  getTenantStorageUsage,
} = require('../services/storage.service');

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

// GET /api/uploads/usage — Tenant-scoped file count and storage bytes (admin/manager)
router.get('/usage', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const usage = await getTenantStorageUsage({ pharmacyId: req.user.pharmacyId });
    res.json({ success: true, data: usage });
  } catch (err) {
    next(err);
  }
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

// DELETE /api/uploads/object — Delete a file strictly inside caller's tenant prefix (admin/manager)
router.delete('/object', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const target = req.body?.key || req.body?.url || req.query?.key || req.query?.url || '';
    const result = await deleteFromR2(target, { pharmacyId: req.user.pharmacyId });
    res.json({ success: true, data: result });
  } catch (err) {
    if (err.statusCode) {
      return res.status(err.statusCode).json({ success: false, message: err.message });
    }
    next(err);
  }
});

module.exports = router;
