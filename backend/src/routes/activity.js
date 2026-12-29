const router = require('express').Router();
const ActivityLog = require('../models/ActivityLog');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.get('/', authenticate, authorize('admin'), checkSubscription, async (req, res, next) => {
  try {
    const data = await ActivityLog.find({ pharmacyId: req.user.pharmacyId }).sort({ createdAt: -1 }).limit(200);
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

module.exports = router;
