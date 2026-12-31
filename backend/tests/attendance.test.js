import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, api } from './setup';

const require = createRequire(import.meta.url);
const Pharmacy = require('../src/models/Pharmacy');
const User = require('../src/models/User');
const { generateToken } = require('../src/middleware/auth');

const OFFICE_LAT = 27.7172;
const OFFICE_LNG = 85.3240;

describe('GPS attendance geofencing, anti-spoof checks, IP soft flag & tenant isolation', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('blocks clock-in when enableAttendance entitlement is disabled', async () => {
    const { authHeader } = await seedTenant();
    const res = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 15 });
    expect(res.status).toBe(403);
  });

  it('enforces 50m Haversine geofence, rejects mock GPS and coarse accuracy, and soft-flags IP mismatch', async () => {
    const { pharmacy, authHeader } = await seedTenant();
    await Pharmacy.findByIdAndUpdate(pharmacy._id, {
      'features.enableAttendance': true,
      attendanceSettings: {
        officeName: 'Putalisadak Branch',
        latitude: OFFICE_LAT,
        longitude: OFFICE_LNG,
        radiusMeters: 50,
        maxAccuracyMeters: 120,
        shiftStart: '09:00',
        graceMinutes: 15,
        weeklyOffDays: [],
        holidays: [],
        allowedWifiIp: '203.0.113.10',
        requireStrictIp: false,
      },
    });

    // Reject missing/null coords (Number(null) === 0 bug regression guard)
    const nullRes = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .send({ lat: null, lng: null, accuracyMeters: 10 });
    expect(nullRes.status).toBe(400);

    // Reject mock GPS spoof
    const mockRes = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 10, isMock: true });
    expect(mockRes.status).toBe(403);
    expect(mockRes.body.message.toLowerCase()).toContain('mock');

    // Reject low GPS accuracy
    const coarseRes = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 250 });
    expect(coarseRes.status).toBe(400);

    // Reject ~165m outside 50m fence
    const farRes = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .send({ lat: OFFICE_LAT + 0.0015, lng: OFFICE_LNG, accuracyMeters: 15 });
    expect(farRes.status).toBe(403);
    expect(farRes.body.message).toMatch(/away/i);

    // Accept ~11m inside 50m fence, soft-flagging IP mismatch without blocking mobile data users
    const okIn = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .set('X-Forwarded-For', '198.51.100.77')
      .send({ lat: OFFICE_LAT + 0.0001, lng: OFFICE_LNG, accuracyMeters: 12 });
    expect(okIn.status).toBe(201);
    expect(okIn.body.data.flagged).toBe(true);
    expect(okIn.body.data.clockIn.distanceMeters).toBeLessThanOrEqual(50);
    expect(okIn.body.data.clockIn.suspiciousFlags[0]).toContain('ip_mismatch');

    // Prevent double clock-in
    const dupIn = await api()
      .post('/api/attendance/clock-in')
      .set('Authorization', authHeader)
      .send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 12 });
    expect(dupIn.status).toBe(409);

    // Clock out cleanly inside fence
    const okOut = await api()
      .post('/api/attendance/clock-out')
      .set('Authorization', authHeader)
      .set('X-Forwarded-For', '203.0.113.10')
      .send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 10 });
    expect(okOut.status).toBe(200);
    expect(okOut.body.data.clockOut).toBeTruthy();
  });

  it('keeps attendance records isolated per pharmacy and blocks staff from team log/config writes', async () => {
    const tenantA = await seedTenant({ name: 'Tenant A', email: 'admina@test.np' });
    const tenantB = await seedTenant({ name: 'Tenant B', email: 'adminb@test.np' });
    await Pharmacy.findByIdAndUpdate(tenantA.pharmacy._id, {
      'features.enableAttendance': true,
      attendanceSettings: { latitude: OFFICE_LAT, longitude: OFFICE_LNG, radiusMeters: 50, weeklyOffDays: [] },
    });

    const staffA = await User.create({
      name: 'Staff A',
      email: 'staffa@test.com',
      password: 'password123',
      role: 'staff',
      pharmacyId: tenantA.pharmacy._id,
    });
    const staffHeader = `Bearer ${generateToken(staffA._id)}`;

    // Staff cannot edit config or view team log
    expect((await api().put('/api/attendance/config').set('Authorization', staffHeader).send({ radiusMeters: 500 })).status).toBe(403);
    expect((await api().get('/api/attendance/records').set('Authorization', staffHeader)).status).toBe(403);

    // Staff clocks in successfully
    expect((await api().post('/api/attendance/clock-in').set('Authorization', staffHeader).send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 10 })).status).toBe(201);

    // Pharmacy A admin sees 1 record; Pharmacy B admin sees 0
    const recA = await api().get('/api/attendance/records').set('Authorization', tenantA.authHeader);
    const recB = await api().get('/api/attendance/records').set('Authorization', tenantB.authHeader);
    expect(recA.body.data).toHaveLength(1);
    expect(recB.body.data).toHaveLength(0);
  });

  it('supports flexible mode (no false late flag) and closes overnight night-shift sessions from yesterday', async () => {
    const Attendance = require('../src/models/Attendance');
    const { getNepalDateKey, getNepalMonthKey } = require('../src/utils/geo');
    const { pharmacy, user, authHeader } = await seedTenant();
    await Pharmacy.findByIdAndUpdate(pharmacy._id, {
      'features.enableAttendance': true,
      attendanceSettings: {
        officeName: '24hr Hospital Pharmacy',
        latitude: OFFICE_LAT,
        longitude: OFFICE_LNG,
        radiusMeters: 50,
        shiftMode: 'flexible',
        shifts: [{ id: 'night', name: 'Night', start: '22:00', end: '06:00', graceMinutes: 15, overnight: true }],
        weeklyOffDays: [],
      },
    });

    // Seed an open night-shift session started 8 hours ago (yesterday in Nepal time)
    const eightHoursAgo = new Date(Date.now() - 8 * 3600 * 1000);
    const yesterdayKey = getNepalDateKey(Date.now() - 86400000);
    await Attendance.create({
      pharmacyId: pharmacy._id,
      userId: user._id,
      dateKey: yesterdayKey,
      monthKey: getNepalMonthKey(eightHoursAgo),
      shiftName: 'Night',
      status: 'present',
      clockIn: {
        at: eightHoursAgo,
        lat: OFFICE_LAT,
        lng: OFFICE_LNG,
        accuracyMeters: 10,
        distanceMeters: 5,
      },
    });

    // Clocking out now closes yesterday's night shift and computes ~480 workedMinutes
    const outRes = await api()
      .post('/api/attendance/clock-out')
      .set('Authorization', authHeader)
      .send({ lat: OFFICE_LAT, lng: OFFICE_LNG, accuracyMeters: 10 });
    expect(outRes.status).toBe(200);
    expect(outRes.body.data.dateKey).toBe(yesterdayKey);
    expect(outRes.body.data.shiftName).toBe('Night');
    expect(outRes.body.data.workedMinutes).toBeGreaterThanOrEqual(479);
  });
});
