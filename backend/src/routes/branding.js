const router = require('express').Router();
const Pharmacy = require('../models/Pharmacy');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.use(authenticate, checkSubscription);

router.get('/', (req, res) => res.json({ success: true, data: req.pharmacy?.branding || {} }));

router.put('/', authorize('admin'), async (req, res, next) => {
  try {
    const { appName = '', logo = '', primary, sidebar, address = '', phone = '', pan = '' } = req.body;
    if (logo && !/^data:image\/(png|jpeg|webp);base64,/.test(logo)) {
      return res.status(400).json({ success: false, message: 'Logo must be a PNG, JPG or WebP image' });
    }
    req.pharmacy.branding = { appName, logo, primary, sidebar, address, phone, pan };
    await req.pharmacy.save();
    res.json({ success: true, data: req.pharmacy.branding });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
