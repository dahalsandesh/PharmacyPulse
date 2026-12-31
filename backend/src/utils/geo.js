/**
 * Pure Haversine geofence math and Nepal-time attendance helpers.
 * Server always computes distance & status — never trusts client booleans.
 */
const dayjs = require('dayjs');
const utc = require('dayjs/plugin/utc');
const timezone = require('dayjs/plugin/timezone');
dayjs.extend(utc);
dayjs.extend(timezone);

const NEPAL_TZ = 'Asia/Kathmandu';
const EARTH_RADIUS_METERS = 6371000;

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

function haversineMeters(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

function isValidCoord(lat, lng) {
  if (lat === null || lat === undefined || lat === '' || lng === null || lng === undefined || lng === '') {
    return false;
  }
  const la = Number(lat);
  const ln = Number(lng);
  return (
    Number.isFinite(la) &&
    Number.isFinite(ln) &&
    la >= -90 &&
    la <= 90 &&
    ln >= -180 &&
    ln <= 180
  );
}

function getNepalDateKey(date = new Date()) {
  return dayjs(date).tz(NEPAL_TZ).format('YYYY-MM-DD');
}

function getNepalMonthKey(date = new Date()) {
  return dayjs(date).tz(NEPAL_TZ).format('YYYY-MM');
}

function getNepalDayOfWeek(date = new Date()) {
  return dayjs(date).tz(NEPAL_TZ).day(); // 0=Sun..6=Sat
}

function evaluateLateness(clockInDate, shiftStart = '09:00', graceMinutes = 15) {
  const nowNpt = dayjs(clockInDate).tz(NEPAL_TZ);
  const [h, m] = String(shiftStart || '09:00').split(':').map((n) => parseInt(n, 10));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return { status: 'present', lateMinutes: 0 };
  const deadline = nowNpt.hour(h).minute(m).second(0).millisecond(0).add(Math.max(0, Number(graceMinutes) || 0), 'minute');
  const diffMin = nowNpt.diff(deadline, 'minute');
  if (diffMin > 0) return { status: 'late', lateMinutes: diffMin };
  return { status: 'present', lateMinutes: 0 };
}

function resolveUserShift(user = {}, cfg = {}) {
  if (cfg.shiftMode === 'flexible' && !user.assignedShiftId) {
    return { id: 'flexible', name: 'Flexible', isFlexible: true };
  }
  const shifts = Array.isArray(cfg.shifts) ? cfg.shifts : [];
  if (user.assignedShiftId) {
    const found = shifts.find((s) => s.id === user.assignedShiftId);
    if (found) {
      return { ...found, isFlexible: false };
    }
  }
  if (cfg.shiftMode === 'flexible') {
    return { id: 'flexible', name: 'Flexible', isFlexible: true };
  }
  return {
    id: 'default',
    name: `${cfg.shiftStart || '09:00'}–${cfg.shiftEnd || '19:00'}`,
    start: cfg.shiftStart || '09:00',
    end: cfg.shiftEnd || '19:00',
    graceMinutes: cfg.graceMinutes ?? 15,
    overnight: false,
    isFlexible: false,
  };
}

function isOffDayOrHoliday(date = new Date(), settings = {}) {
  const dateKey = getNepalDateKey(date);
  const dow = getNepalDayOfWeek(date);
  const offDays = Array.isArray(settings.weeklyOffDays) ? settings.weeklyOffDays : [6];
  const holiday = (settings.holidays || []).find((h) => h.date === dateKey);
  if (holiday) return { isHoliday: true, isOffDay: false, label: holiday.name || 'Holiday' };
  if (offDays.includes(dow)) return { isHoliday: false, isOffDay: true, label: 'Weekly Off' };
  return { isHoliday: false, isOffDay: false, label: '' };
}

module.exports = {
  NEPAL_TZ,
  haversineMeters,
  isValidCoord,
  getNepalDateKey,
  getNepalMonthKey,
  getNepalDayOfWeek,
  evaluateLateness,
  resolveUserShift,
  isOffDayOrHoliday,
};
