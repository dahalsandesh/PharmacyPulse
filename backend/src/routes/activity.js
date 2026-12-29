const router = require('express').Router();
const ActivityLog = require('../models/ActivityLog');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.get('/', authenticate, authorize('admin'), checkSubscription, async (req, res, next) => {
  try {
    const pharmacyId = req.user.pharmacyId;
    const { category, severity, status, search, page = 1, limit = 100 } = req.query;

    const query = { pharmacyId };
    if (category) query.category = category;
    if (severity) query.severity = severity;
    if (status) query.status = status;
    if (search) {
      const escaped = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { action: { $regex: escaped, $options: 'i' } },
        { details: { $regex: escaped, $options: 'i' } },
        { userName: { $regex: escaped, $options: 'i' } },
        { actorEmail: { $regex: escaped, $options: 'i' } },
        { ip: { $regex: escaped, $options: 'i' } },
      ];
    }

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 100));

    const [total, data, highRiskCount, deleteCount, priceChangeCount, failedLoginsCount] = await Promise.all([
      ActivityLog.countDocuments(query),
      ActivityLog.find(query)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit),
      ActivityLog.countDocuments({ pharmacyId, severity: 'high' }),
      ActivityLog.countDocuments({ pharmacyId, category: 'delete' }),
      ActivityLog.countDocuments({ pharmacyId, category: 'price_change' }),
      ActivityLog.countDocuments({ pharmacyId, category: 'auth', status: 'failed' }),
    ]);

    res.json({
      success: true,
      data,
      summary: {
        highRiskCount,
        deleteCount,
        priceChangeCount,
        failedLoginsCount,
      },
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        pages: Math.ceil(total / safeLimit),
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
