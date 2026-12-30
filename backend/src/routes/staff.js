const router = require('express').Router();
const User = require('../models/User');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.use(authenticate, authorize('admin'), checkSubscription);

const MANAGED_ROLES = ['manager', 'staff'];

router.get('/', async (req, res, next) => {
  try {
    const data = await User.find({ pharmacyId: req.user.pharmacyId, role: { $in: MANAGED_ROLES } }).sort({ role: 1, name: 1 });
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, email, password, role = 'staff', assignedShiftId = '' } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Name, email and a password of 6+ characters are required' });
    }
    const safeRole = MANAGED_ROLES.includes(role) ? role : 'staff';
    if (await User.findOne({ email: String(email).toLowerCase() })) {
      return res.status(409).json({ success: false, message: 'Email already in use' });
    }
    const data = await User.create({
      name,
      email,
      password,
      role: safeRole,
      assignedShiftId: String(assignedShiftId || '').trim().slice(0, 40),
      pharmacyId: req.user.pharmacyId,
    });
    res.status(201).json({ success: true, data });
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, pharmacyId: req.user.pharmacyId, role: { $in: MANAGED_ROLES } });
    if (!user) return res.status(404).json({ success: false, message: 'Team member not found' });
    const { isActive, password, role, assignedShiftId } = req.body;
    if (isActive !== undefined) user.isActive = isActive;
    if (password) user.password = password;
    if (role !== undefined && MANAGED_ROLES.includes(role)) user.role = role;
    if (assignedShiftId !== undefined) user.assignedShiftId = String(assignedShiftId || '').trim().slice(0, 40);
    await user.save();
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
});

module.exports = router;
