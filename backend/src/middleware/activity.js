const ActivityLog = require('../models/ActivityLog');
const Medicine = require('../models/Medicine');

const AREAS = { medicines: 'Medicine', stock: 'Stock', sales: 'Sale', returns: 'Return', damage: 'Damage', suppliers: 'Supplier', staff: 'Staff', branding: 'Branding' };
const VERBS = { POST: 'added', PUT: 'updated', PATCH: 'updated', DELETE: 'removed' };
const FIELDS = ['name', 'medicineName', 'batchNumber', 'quantity', 'sellingPrice', 'purchasePrice', 'discount', 'paymentMethod', 'isActive'];

const describe = (body = {}) => {
  const parts = FIELDS.filter((k) => body[k] !== undefined && body[k] !== '').map((k) => `${k}: ${body[k]}`);
  if (Array.isArray(body.items)) parts.push(body.items.map((i) => `${i.medicineName || 'item'} x ${i.quantity}`).join(', '));
  return parts.join('; ').slice(0, 400);
};

module.exports = async (req, res, next) => {
  const [area, id] = req.path.split('/').filter(Boolean);
  if (!VERBS[req.method] || !AREAS[area]) return next();
  let before = null;
  if (area === 'medicines' && id) before = await Medicine.findById(id).lean().catch(() => null);
  res.on('finish', () => {
    if (res.statusCode >= 300 || !req.user?.pharmacyId) return;
    let details = describe(req.body);
    if (before) {
      details = `${before.name}; ${details}`;
      const price = req.body?.sellingPrice;
      if (price !== undefined && Number(price) !== before.sellingPrice) details = `Price ${before.sellingPrice} to ${price}; ${details}`;
    }
    ActivityLog.create({ pharmacyId: req.user.pharmacyId, userName: req.user.name, action: `${AREAS[area]} ${VERBS[req.method]}`, details })
      .catch((err) => console.error('Activity log failed:', err.message));
  });
  next();
};
