const express = require('express');
const router = express.Router();
const dayjs = require('dayjs');
const Attendance = require('../models/Attendance');
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');
const { extractRequestMeta } = require('../utils/requestMeta');
const {
  haversineMeters,
  isValidCoord,
  getNepalDateKey,
  getNepalMonthKey,
  evaluateLateness,
  resolveUserShift,
  isOffDayOrHoliday,
} = require('../utils/geo');

router.use(authenticate, checkSubscription);

function getAttendanceConfig(pharmacy) {
  const s = pharmacy?.attendanceSettings || {};
  return {
    enabled: Boolean(pharmacy?.features?.enableAttendance),
    officeName: s.officeName || 'Main Branch',
    latitude: typeof s.latitude === 'number' ? s.latitude : null,
    longitude: typeof s.longitude === 'number' ? s.longitude : null,
    radiusMeters: Number(s.radiusMeters) || 50,
    maxAccuracyMeters: Number(s.maxAccuracyMeters) || 120,
    shiftMode: s.shiftMode === 'shifts' ? 'shifts' : 'flexible',
    shiftStart: s.shiftStart || '09:00',
    shiftEnd: s.shiftEnd || '19:00',
    graceMinutes: s.graceMinutes !== undefined ? Number(s.graceMinutes) : 15,
    shifts: Array.isArray(s.shifts) ? s.shifts : [],
    weeklyOffDays: Array.isArray(s.weeklyOffDays) ? s.weeklyOffDays : [6],
    holidays: Array.isArray(s.holidays) ? s.holidays : [],
    allowedWifiIp: s.allowedWifiIp || '',
    requireStrictIp: Boolean(s.requireStrictIp),
  };
}

function formatLocationText(meta) {
  return [meta?.location?.city, meta?.location?.region, meta?.location?.country].filter(Boolean).join(', ');
}

function verifyLocationPunch(req, cfg) {
  if (!cfg.enabled) {
    return { ok: false, status: 403, message: 'Attendance module is not enabled for this pharmacy.' };
  }
  if (!isValidCoord(cfg.latitude, cfg.longitude)) {
    return { ok: false, status: 400, message: 'Office GPS location has not been configured by Admin yet.' };
  }

  const { lat, lng, accuracyMeters = 0, isMock = false, notes = '' } = req.body || {};
  if (!isValidCoord(lat, lng)) {
    return { ok: false, status: 400, message: 'Valid precise GPS coordinates are required.' };
  }
  if (Boolean(isMock)) {
    return { ok: false, status: 403, message: 'Mock / spoofed GPS location detected. Please disable fake GPS apps.' };
  }

  const acc = Number(accuracyMeters);
  if (Number.isFinite(acc) && acc > cfg.maxAccuracyMeters) {
    return {
      ok: false,
      status: 400,
      message: `GPS accuracy too low (${Math.round(acc)}m). Move closer to a window or door (need ≤${cfg.maxAccuracyMeters}m).`,
    };
  }

  const distanceMeters = haversineMeters(cfg.latitude, cfg.longitude, Number(lat), Number(lng));
  if (distanceMeters > cfg.radiusMeters) {
    return {
      ok: false,
      status: 403,
      message: `You are ${distanceMeters}m away from ${cfg.officeName} (allowed: ${cfg.radiusMeters}m).`,
    };
  }

  const meta = extractRequestMeta(req);
  const suspiciousFlags = [];
  if (cfg.allowedWifiIp && meta.ip && meta.ip !== cfg.allowedWifiIp) {
    if (cfg.requireStrictIp) {
      return {
        ok: false,
        status: 403,
        message: 'Attendance requires connecting to the pharmacy Wi-Fi network.',
      };
    }
    suspiciousFlags.push(`ip_mismatch:${meta.ip}`);
  }

  return {
    ok: true,
    punch: {
      at: new Date(),
      lat: Number(lat),
      lng: Number(lng),
      accuracyMeters: Number.isFinite(acc) ? Math.round(acc) : 0,
      distanceMeters,
      ip: meta.ip || '',
      deviceType: meta.deviceType || '',
      os: meta.os || '',
      location: formatLocationText(meta),
      isMock: false,
      suspiciousFlags,
      notes: String(notes || '').trim().slice(0, 200),
    },
  };
}

// GET /api/attendance/config — Config + caller's today status
router.get('/config', async (req, res, next) => {
  try {
    const cfg = getAttendanceConfig(req.pharmacy);
    const todayKey = getNepalDateKey();
    const yesterdayKey = getNepalDateKey(Date.now() - 86400000);
    // Find today's record OR an unclosed overnight night-shift session from yesterday (<=20h old)
    let activeRecord = await Attendance.findOne({
      pharmacyId: req.user.pharmacyId,
      userId: req.user._id,
      dateKey: todayKey,
    }).lean();
    if (!activeRecord) {
      const openYesterday = await Attendance.findOne({
        pharmacyId: req.user.pharmacyId,
        userId: req.user._id,
        dateKey: yesterdayKey,
        clockOut: null,
      }).lean();
      if (openYesterday?.clockIn && Date.now() - new Date(openYesterday.clockIn.at).getTime() <= 20 * 3600 * 1000) {
        activeRecord = openYesterday;
      }
    }

    const assignedShift = resolveUserShift(req.user, cfg);
    const dayInfo = isOffDayOrHoliday(new Date(), cfg);
    res.json({
      success: true,
      data: {
        config: {
          ...cfg,
          // Only admins see allowedWifiIp configuration detail
          allowedWifiIp: req.user.role === 'admin' ? cfg.allowedWifiIp : undefined,
        },
        assignedShift,
        todayKey,
        dayInfo,
        todayRecord: activeRecord,
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/attendance/config — Admin configures geofence, shift, off days & holidays
router.put('/config', authorize('admin'), async (req, res, next) => {
  try {
    const body = req.body || {};
    const cur = req.pharmacy.attendanceSettings || {};

    const nextLat = body.latitude === null || body.latitude === '' ? null : (body.latitude !== undefined ? Number(body.latitude) : cur.latitude);
    const nextLng = body.longitude === null || body.longitude === '' ? null : (body.longitude !== undefined ? Number(body.longitude) : cur.longitude);
    if ((nextLat !== null || nextLng !== null) && !isValidCoord(nextLat, nextLng)) {
      return res.status(400).json({ success: false, message: 'Invalid office latitude/longitude coordinates.' });
    }

    const weeklyOffDays = Array.isArray(body.weeklyOffDays)
      ? body.weeklyOffDays.map((d) => parseInt(d, 10)).filter((d) => d >= 0 && d <= 6)
      : (Array.isArray(cur.weeklyOffDays) ? cur.weeklyOffDays : [6]);

    const holidays = Array.isArray(body.holidays)
      ? body.holidays
          .filter((h) => h && /^\d{4}-\d{2}-\d{2}$/.test(String(h.date || '')) && String(h.name || '').trim())
          .map((h) => ({ date: String(h.date), name: String(h.name).trim().slice(0, 80) }))
      : (cur.holidays || []);

    const shifts = Array.isArray(body.shifts)
      ? body.shifts
          .filter((sh) => sh && String(sh.name || '').trim() && sh.start && sh.end)
          .map((sh, i) => ({
            id: String(sh.id || `shift_${i}_${Date.now()}`).trim().slice(0, 40),
            name: String(sh.name).trim().slice(0, 40),
            start: String(sh.start).trim(),
            end: String(sh.end).trim(),
            graceMinutes: Math.min(120, Math.max(0, parseInt(sh.graceMinutes ?? 15, 10) || 0)),
            overnight: Boolean(sh.overnight || sh.end <= sh.start),
          }))
      : (Array.isArray(cur.shifts) ? cur.shifts : []);

    req.pharmacy.attendanceSettings = {
      officeName: String(body.officeName ?? cur.officeName ?? 'Main Branch').trim().slice(0, 80),
      latitude: nextLat,
      longitude: nextLng,
      radiusMeters: Math.min(500, Math.max(20, parseInt(body.radiusMeters ?? cur.radiusMeters ?? 50, 10) || 50)),
      maxAccuracyMeters: Math.min(500, Math.max(30, parseInt(body.maxAccuracyMeters ?? cur.maxAccuracyMeters ?? 120, 10) || 120)),
      shiftMode: body.shiftMode === 'shifts' ? 'shifts' : (body.shiftMode === 'flexible' ? 'flexible' : (cur.shiftMode || 'flexible')),
      shiftStart: String(body.shiftStart ?? cur.shiftStart ?? '09:00').trim(),
      shiftEnd: String(body.shiftEnd ?? cur.shiftEnd ?? '19:00').trim(),
      graceMinutes: Math.min(120, Math.max(0, parseInt(body.graceMinutes ?? cur.graceMinutes ?? 15, 10) || 0)),
      shifts,
      weeklyOffDays: [...new Set(weeklyOffDays)],
      holidays,
      allowedWifiIp: String(body.allowedWifiIp ?? cur.allowedWifiIp ?? '').trim().slice(0, 64),
      requireStrictIp: body.requireStrictIp !== undefined ? Boolean(body.requireStrictIp) : Boolean(cur.requireStrictIp),
    };

    await req.pharmacy.save();
    res.json({ success: true, data: getAttendanceConfig(req.pharmacy) });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/clock-in
router.post('/clock-in', async (req, res, next) => {
  try {
    const cfg = getAttendanceConfig(req.pharmacy);
    const check = verifyLocationPunch(req, cfg);
    if (!check.ok) {
      return res.status(check.status).json({ success: false, message: check.message });
    }

    const now = check.punch.at;
    const dateKey = getNepalDateKey(now);
    const monthKey = getNepalMonthKey(now);

    const existing = await Attendance.findOne({
      pharmacyId: req.user.pharmacyId,
      userId: req.user._id,
      dateKey,
    });
    if (existing?.clockIn) {
      return res.status(409).json({ success: false, message: 'Already clocked in today.' });
    }

    const shift = resolveUserShift(req.user, cfg);
    const dayInfo = isOffDayOrHoliday(now, cfg);
    const lateness = dayInfo.isHoliday
      ? { status: 'holiday', lateMinutes: 0 }
      : dayInfo.isOffDay
        ? { status: 'off_day', lateMinutes: 0 }
        : shift.isFlexible
          ? { status: 'present', lateMinutes: 0 }
          : evaluateLateness(now, shift.start, shift.graceMinutes);

    const record = await Attendance.create({
      pharmacyId: req.user.pharmacyId,
      userId: req.user._id,
      dateKey,
      monthKey,
      shiftName: shift.name || 'Flexible',
      status: lateness.status,
      lateMinutes: lateness.lateMinutes,
      flagged: check.punch.suspiciousFlags.length > 0,
      clockIn: check.punch,
    });

    res.status(201).json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
});

// POST /api/attendance/clock-out
router.post('/clock-out', async (req, res, next) => {
  try {
    const cfg = getAttendanceConfig(req.pharmacy);
    const check = verifyLocationPunch(req, cfg);
    if (!check.ok) {
      return res.status(check.status).json({ success: false, message: check.message });
    }

    const now = check.punch.at;
    const dateKey = getNepalDateKey(now);
    const yesterdayKey = getNepalDateKey(now.getTime() - 86400000);
    let record = await Attendance.findOne({
      pharmacyId: req.user.pharmacyId,
      userId: req.user._id,
      dateKey,
    });
    // Support overnight / 24hr night shifts crossing midnight (open session from yesterday <= 20h)
    if (!record?.clockIn) {
      const openYesterday = await Attendance.findOne({
        pharmacyId: req.user.pharmacyId,
        userId: req.user._id,
        dateKey: yesterdayKey,
        clockOut: null,
      });
      if (openYesterday?.clockIn && now.getTime() - new Date(openYesterday.clockIn.at).getTime() <= 20 * 3600 * 1000) {
        record = openYesterday;
      }
    }

    if (!record?.clockIn) {
      return res.status(400).json({ success: false, message: 'Please clock in first today.' });
    }
    if (record.clockOut) {
      return res.status(409).json({ success: false, message: 'Already clocked out today.' });
    }

    record.clockOut = check.punch;
    record.workedMinutes = Math.max(0, dayjs(now).diff(dayjs(record.clockIn.at), 'minute'));
    if (check.punch.suspiciousFlags.length > 0) record.flagged = true;
    await record.save();

    res.json({ success: true, data: record });
  } catch (err) {
    next(err);
  }
});

// GET /api/attendance/my?month=YYYY-MM
router.get('/my', async (req, res, next) => {
  try {
    const monthKey = /^\d{4}-\d{2}$/.test(String(req.query.month || ''))
      ? String(req.query.month)
      : getNepalMonthKey();
    const records = await Attendance.find({
      pharmacyId: req.user.pharmacyId,
      userId: req.user._id,
      monthKey,
    }).sort({ dateKey: -1 }).lean();

    const summary = {
      monthKey,
      daysWorked: records.length,
      lateDays: records.filter((r) => r.status === 'late').length,
      totalMinutes: records.reduce((s, r) => s + (r.workedMinutes || 0), 0),
    };
    res.json({ success: true, data: { records, summary } });
  } catch (err) {
    next(err);
  }
});

// GET /api/attendance/records?month=YYYY-MM&date=YYYY-MM-DD — Admin & Manager team view
router.get('/records', authorize('admin', 'manager'), async (req, res, next) => {
  try {
    const filter = { pharmacyId: req.user.pharmacyId };
    if (req.query.date && /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.date))) {
      filter.dateKey = String(req.query.date);
    } else {
      filter.monthKey = /^\d{4}-\d{2}$/.test(String(req.query.month || ''))
        ? String(req.query.month)
        : getNepalMonthKey();
    }
    const records = await Attendance.find(filter)
      .populate('userId', 'name email role')
      .sort({ dateKey: -1, createdAt: -1 })
      .lean();

    res.json({ success: true, data: records });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
