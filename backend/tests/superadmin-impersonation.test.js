import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, api } from './setup';

const require = createRequire(import.meta.url);
const User = require('../src/models/User');
const ActivityLog = require('../src/models/ActivityLog');
const PlatformAuditLog = require('../src/models/PlatformAuditLog');
const { generateToken } = require('../src/middleware/auth');

describe('Hidden superadmin console login, private audit logs & impersonation', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('hides superadmin from public /api/auth/login and logs console login with IP, OS, device & location', async () => {
    await User.create({
      name: 'Platform Op',
      email: 'ops@platform.np',
      password: 'Password@123',
      role: 'superadmin',
      pharmacyId: null,
    });
    await seedTenant({ name: 'Care Pharma', email: 'owner@care.np', role: 'admin' });

    const publicAttempt = await api()
      .post('/api/auth/login')
      .set('User-Agent', 'Mozilla/5.0 (Linux; Android 14) Chrome/120.0.0.0 Mobile Safari/537.36')
      .set('X-Forwarded-For', '203.0.113.55')
      .send({ email: 'ops@platform.np', password: 'Password@123' });
    expect(publicAttempt.status).toBe(401);
    expect(publicAttempt.body.message).toBe('Invalid credentials');

    const adminOnConsole = await api()
      .post('/api/auth/console-login')
      .send({ email: 'owner@care.np', password: 'Password@123' });
    expect(adminOnConsole.status).toBe(401);

    const ok = await api()
      .post('/api/auth/console-login')
      .set('User-Agent', 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/121.0.0.0 Safari/537.36')
      .set('CF-Connecting-IP', '198.51.100.77')
      .set('CF-IPCity', 'Kathmandu')
      .set('CF-IPCountry', 'NP')
      .send({ email: '  OPS@platform.np  ', password: 'Password@123' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.role).toBe('superadmin');

    // Verify full forensic metadata stored in PlatformAuditLog
    const audit = await PlatformAuditLog.findOne({ action: 'Superadmin console login' });
    expect(audit).toBeTruthy();
    expect(audit.ip).toBe('198.51.100.77');
    expect(audit.device.os).toBe('Linux');
    expect(audit.device.browser).toBe('Chrome 121');
    expect(audit.device.deviceType).toBe('desktop');
    expect(audit.location.city).toBe('Kathmandu');
    expect(audit.location.country).toBe('NP');
    expect(audit.location.source).toBe('cloudflare');
  });

  it('keeps impersonation & support actions exclusively in PlatformAuditLog (never visible in tenant ActivityLog)', async () => {
    const superadmin = await User.create({
      name: 'Platform Op',
      email: 'ops@platform.np',
      password: 'Password@123',
      role: 'superadmin',
      pharmacyId: null,
    });
    const superToken = generateToken(superadmin._id);
    const tenant = await seedTenant({ name: 'Himal Pharma', email: 'himal@pharma.np', role: 'admin' });

    // Tenant admin blocked from impersonate & audit-logs
    expect(
      (await api().post(`/api/admin/pharmacies/${tenant.pharmacy._id}/impersonate`).set('Authorization', tenant.authHeader)).status,
    ).toBe(403);
    expect(
      (await api().get('/api/admin/audit-logs').set('Authorization', tenant.authHeader)).status,
    ).toBe(403);

    // Superadmin impersonates tenant admin with Vercel geo headers
    const imp = await api()
      .post(`/api/admin/pharmacies/${tenant.pharmacy._id}/impersonate`)
      .set('Authorization', `Bearer ${superToken}`)
      .set('X-Real-IP', '192.0.2.10')
      .set('X-Vercel-IP-City', 'Pokhara')
      .set('X-Vercel-IP-Country', 'NP')
      .set('User-Agent', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_2 like Mac OS X) Version/17.2 Mobile/15E148 Safari/604.1');
    expect(imp.status).toBe(200);
    const impHeader = `Bearer ${imp.body.data.token}`;

    // Perform a write while impersonating
    const medRes = await api()
      .post('/api/medicines')
      .set('Authorization', impHeader)
      .send({ name: 'Debug Med', sellingPrice: 50 });
    expect(medRes.status).toBe(201);

    // Wait a tick for res.on('finish') audit write
    await new Promise((r) => setTimeout(r, 80));

    // Tenant cannot see superadmin impersonation OR support actions in their ActivityLog
    expect(await ActivityLog.countDocuments({ pharmacyId: tenant.pharmacy._id })).toBe(0);

    // SuperAdmin DOES see both in PlatformAuditLog with IP/device/location
    const impLog = await PlatformAuditLog.findOne({ category: 'impersonation' });
    expect(impLog).toBeTruthy();
    expect(impLog.ip).toBe('192.0.2.10');
    expect(impLog.device.os).toBe('iOS 17.2');
    expect(impLog.device.deviceType).toBe('mobile');
    expect(impLog.location.city).toBe('Pokhara');
    expect(impLog.location.source).toBe('vercel');

    const actionLog = await PlatformAuditLog.findOne({ category: 'tenant_action' });
    expect(actionLog).toBeTruthy();
    expect(actionLog.action).toContain('Medicine added');

    // Superadmin can read /api/admin/audit-logs
    const logsRes = await api()
      .get('/api/admin/audit-logs')
      .set('Authorization', `Bearer ${superToken}`);
    expect(logsRes.status).toBe(200);
    expect(logsRes.body.data.length).toBeGreaterThanOrEqual(2);

    // Still blocked from /api/admin & password change
    expect((await api().get('/api/admin/pharmacies').set('Authorization', impHeader)).status).toBe(403);
    expect(
      (await api().put('/api/auth/change-password').set('Authorization', impHeader).send({ currentPassword: 'Password@123', newPassword: 'NewPassword@123' })).status,
    ).toBe(403);
  });
});
