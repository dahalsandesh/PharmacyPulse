const router = require('express').Router();
const User = require('../models/User');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

router.use(authenticate, authorize('admin'), checkSubscription);

router.get('/', async (req, res, next) => {
  try {
    const data = await User.find({ pharmacyId: req.user.pharmacyId, role: 'staff' }).sort({ name: 1 });
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    if (!name || !email || !password || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Name, email and a password of 6+ characters are required' });
    }
    if (await User.findOne({ email: String(email).toLowerCase() })) {
      return res.status(409).json({ success: false, message: 'Email already in use' });
    }
    const data = await User.create({ name, email, password, role: 'staff', pharmacyId: req.user.pharmacyId });
    res.status(201).json({ success: true, data });
  } catch (err) { next(err); }
});

router.put('/:id', async (req, res, next) => {
  try {
    const user = await User.findOne({ _id: req.params.id, pharmacyId: req.user.pharmacyId, role: 'staff' });
    if (!user) return res.status(404).json({ success: false, message: 'Staff member not found' });
    const { isActive, password } = req.body;
    if (isActive !== undefined) user.isActive = isActive;
    if (password) user.password = password;
    await user.save();
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
});

module.exports = router;
