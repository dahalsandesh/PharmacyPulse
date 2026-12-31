const router = require('express').Router();
const Attendance = require('../models/Attendance');
const Pharmacy = require('../models/Pharmacy');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');

const RADIUS = 50; // metres
const MAX_ACCURACY = 50; // reject vaguer GPS readings
const MAX_SHIFT = 16 * 60 * 60 * 1000; // older open shifts count as a missed clock-out

router.use(authenticate, authorize('admin', 'staff'), checkSubscription);

const isCoord = (lat, lng) =>
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;

// Haversine distance in metres
const distanceM = (a, b) => {
  const rad = (d) => (d * Math.PI) / 180;
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const nepalDate = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kathmandu' }).format(new Date());

const openShift = async (userId) => {
  await Attendance.updateMany(
    { userId, isOpen: true, 'clockIn.at': { $lt: new Date(Date.now() - MAX_SHIFT) } },
    { isOpen: false }
  );
  return Attendance.findOne({ userId, isOpen: true });
};

// The server measures the distance itself; it never trusts a distance sent by the browser
const verifyLocation = (req, res, next) => {
  const site = req.pharmacy.location;
  if (!isCoord(site?.lat, site?.lng)) {
    return res.status(400).json({ success: false, message: 'Pharmacy location is not set. Ask your admin to set it.' });
  }
  const { lat, lng, accuracy } = req.body || {};
  if (!isCoord(lat, lng) || !Number.isFinite(accuracy) || accuracy < 0) {
    return res.status(400).json({ success: false, message: 'A valid location is required' });
  }
  if (accuracy > MAX_ACCURACY) {
    return res.status(400).json({ success: false, message: `GPS is only accurate to ${Math.round(accuracy)} m. Turn on precise location and try again.` });
  }
  const distance = Math.round(distanceM(site, { lat, lng }));
  if (distance > RADIUS) {
    return res.status(403).json({ success: false, message: `You are ${distance} m away. You must be within ${RADIUS} m.` });
  }
  req.punch = { at: new Date(), lat, lng, accuracy, distance };
  next();
};

router.get('/me', async (req, res, next) => {
  try {
    const open = await openShift(req.user._id);
    const history = await Attendance.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(30);
    const { lat, lng } = req.pharmacy.location || {};
    res.json({ success: true, data: { open, history, radius: RADIUS, maxAccuracy: MAX_ACCURACY, site: isCoord(lat, lng) ? { lat, lng } : null } });
  } catch (err) { next(err); }
});

router.post('/clock-in', verifyLocation, async (req, res, next) => {
  try {
    if (await openShift(req.user._id)) {
      return res.status(409).json({ success: false, message: 'You are already clocked in' });
    }
    const data = await Attendance.create({ pharmacyId: req.user.pharmacyId, userId: req.user._id, date: nepalDate(), clockIn: req.punch });
    res.status(201).json({ success: true, data });
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ success: false, message: 'You are already clocked in' });
    next(err);
  }
});

router.post('/clock-out', verifyLocation, async (req, res, next) => {
  try {
    const shift = await openShift(req.user._id);
    if (!shift) return res.status(409).json({ success: false, message: 'You are not clocked in' });
    shift.clockOut = req.punch;
    shift.isOpen = false;
    await shift.save();
    res.json({ success: true, data: shift });
  } catch (err) { next(err); }
});

router.get('/team', authorize('admin'), async (req, res, next) => {
  try {
    const data = await Attendance.find({ pharmacyId: req.user.pharmacyId })
      .populate('userId', 'name').sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data });
  } catch (err) { next(err); }
});

router.put('/location', authorize('admin'), async (req, res, next) => {
  try {
    const { lat, lng } = req.body || {};
    if (!isCoord(lat, lng)) return res.status(400).json({ success: false, message: 'Enter a valid latitude and longitude' });
    await Pharmacy.updateOne({ _id: req.user.pharmacyId }, { location: { lat, lng } });
    res.json({ success: true });
  } catch (err) { next(err); }
});

module.exports = router;
