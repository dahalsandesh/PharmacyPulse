const jwt = require('jsonwebtoken');
const ActivityLog = require('../models/ActivityLog');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const Medicine = require('../models/Medicine');
const User = require('../models/User');
const { getEnv } = require('../config/env');
const { extractRequestMeta } = require('../utils/requestMeta');

const AREAS = {
  medicines: 'Medicine',
  services: 'Service',
  stock: 'Stock',
  sales: 'Sale',
  estimates: 'Estimate',
  customers: 'Customer',
  returns: 'Return',
  damage: 'Damage',
  suppliers: 'Supplier',
  staff: 'Staff',
  branding: 'Branding',
};
const VERBS = { POST: 'added', PUT: 'updated', PATCH: 'updated', DELETE: 'removed' };
const FIELDS = ['name', 'medicineName', 'batchNumber', 'quantity', 'sellingPrice', 'purchasePrice', 'discount', 'paymentMethod', 'reason', 'isActive'];

const describe = (body = {}) => {
  const parts = FIELDS.filter((k) => body[k] !== undefined && body[k] !== '').map((k) => `${k}: ${body[k]}`);
  if (Array.isArray(body.items)) parts.push(body.items.map((i) => `${i.medicineName || 'item'} x ${i.quantity}`).join(', '));
  return parts.join('; ').slice(0, 400);
};

function classifyAction({ area, method, priceChanged }) {
  if (method === 'DELETE') {
    return { category: 'delete', severity: 'high' };
  }
  if (priceChanged) {
    return { category: 'price_change', severity: 'high' };
  }
  if (area === 'damage') return { category: 'damage', severity: 'medium' };
  if (area === 'returns') return { category: 'return', severity: 'medium' };
  if (area === 'staff') return { category: 'staff', severity: 'medium' };
  if (area === 'branding') return { category: 'settings', severity: 'medium' };
  if (area === 'sales' || area === 'estimates' || area === 'customers') return { category: 'sale', severity: 'low' };
  if (area === 'stock' || area === 'medicines' || area === 'suppliers' || area === 'services') return { category: 'stock', severity: 'low' };
  return { category: 'other', severity: 'low' };
}

module.exports = async (req, res, next) => {
  const [area, id] = req.path.split('/').filter(Boolean);
  if (!VERBS[req.method] || !AREAS[area]) return next();

  let before = null;
  if (area === 'medicines' && id && req.method === 'PUT') {
    try {
      let pharmacyId = req.user?.pharmacyId || null;
      if (!pharmacyId && req.headers.authorization?.startsWith('Bearer ')) {
        const decoded = jwt.verify(req.headers.authorization.split(' ')[1], getEnv().jwtSecret);
        const actor = await User.findById(decoded.userId).select('pharmacyId').lean();
        pharmacyId = actor?.pharmacyId || null;
      }
      if (pharmacyId) {
        before = await Medicine.findOne({ _id: id, pharmacyId }).lean();
      }
    } catch {
      before = null;
    }
  }

  const meta = extractRequestMeta(req);
  const fullPath = `${req.baseUrl || ''}${req.path || ''}`.slice(0, 120);

  res.on('finish', () => {
    if (res.statusCode >= 300 || !req.user?.pharmacyId) return;

    let details = describe(req.body);
    let priceChanged = false;
    if (before) {
      details = `${before.name}; ${details}`;
      const price = req.body?.sellingPrice;
      if (price !== undefined && Number(price) !== before.sellingPrice) {
        priceChanged = true;
        details = `Price ${before.sellingPrice} -> ${price}; ${details}`;
      }
    }

    const { category, severity } = classifyAction({ area, method: req.method, priceChanged });
    const actionLabel =
      req.method === 'DELETE' && area === 'sales'
        ? 'Sale voided'
        : `${AREAS[area]} ${VERBS[req.method]}`;

    // SuperAdmin support impersonation actions go ONLY to PlatformAuditLog (hidden from tenants)
    if (req.isImpersonation) {
      PlatformAuditLog.create({
        category: 'tenant_action',
        action: `${actionLabel} (Support View)`,
        actorId: req.impersonatedBy || null,
        actorRole: 'superadmin',
        targetPharmacyId: req.user.pharmacyId,
        targetUserId: req.user._id,
        targetEmail: req.user.email || '',
        details: `${req.method} ${fullPath} — ${details}`,
        status: 'success',
        ...meta,
      }).catch((err) => console.error('Platform audit log failed:', err.message));
      return;
    }

    ActivityLog.create({
      pharmacyId: req.user.pharmacyId,
      actorId: req.user._id,
      userName: req.user.name,
      actorEmail: req.user.email || '',
      actorRole: req.user.role || '',
      category,
      severity,
      status: 'success',
      method: req.method,
      path: fullPath,
      action: actionLabel,
      details,
      ...meta,
    }).catch((err) => console.error('Activity log failed:', err.message));
  });
  next();
};
