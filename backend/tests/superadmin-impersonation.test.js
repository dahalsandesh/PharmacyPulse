import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, api } from './setup';

const require = createRequire(import.meta.url);
const User = require('../src/models/User');
const ActivityLog = require('../src/models/ActivityLog');
const { generateToken } = require('../src/middleware/auth');

describe('Hidden superadmin console login & audited tenant impersonation', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('hides superadmin from public /api/auth/login and restricts /api/auth/console-login to superadmin', async () => {
    await User.create({
      name: 'Platform Op',
      email: 'ops@platform.np',
      password: 'Password@123',
      role: 'superadmin',
      pharmacyId: null,
    });
    await seedTenant({ name: 'Care Pharma', email: 'owner@care.np', role: 'admin' });

    // Superadmin rejected with generic 401 on public pharmacy login
    const publicAttempt = await api()
      .post('/api/auth/login')
      .send({ email: 'ops@platform.np', password: 'Password@123' });
    expect(publicAttempt.status).toBe(401);
    expect(publicAttempt.body.message).toBe('Invalid credentials');

    // Pharmacy admin rejected on hidden console login
    const adminOnConsole = await api()
      .post('/api/auth/console-login')
      .send({ email: 'owner@care.np', password: 'Password@123' });
    expect(adminOnConsole.status).toBe(401);

    // Superadmin succeeds on console login
    const ok = await api()
      .post('/api/auth/console-login')
      .send({ email: '  OPS@platform.np  ', password: 'Password@123' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.user.role).toBe('superadmin');
  });

  it('allows audited impersonation scoped to tenant, blocks /api/admin and password changes', async () => {
    const superadmin = await User.create({
      name: 'Platform Op',
      email: 'ops@platform.np',
      password: 'Password@123',
      role: 'superadmin',
      pharmacyId: null,
    });
    const superToken = generateToken(superadmin._id);
    const tenant = await seedTenant({ name: 'Himal Pharma', email: 'himal@pharma.np', role: 'admin' });

    // Regular tenant admin cannot impersonate
    const forbidden = await api()
      .post(`/api/admin/pharmacies/${tenant.pharmacy._id}/impersonate`)
      .set('Authorization', tenant.authHeader);
    expect(forbidden.status).toBe(403);

    // Superadmin impersonates tenant admin
    const imp = await api()
      .post(`/api/admin/pharmacies/${tenant.pharmacy._id}/impersonate`)
      .set('Authorization', `Bearer ${superToken}`);
    expect(imp.status).toBe(200);
    expect(imp.body.data.impersonation).toBe(true);
    expect(imp.body.data.user.role).toBe('admin');

    const impHeader = `Bearer ${imp.body.data.token}`;

    // Impersonation token works on tenant routes
    const meds = await api().get('/api/medicines').set('Authorization', impHeader);
    expect(meds.status).toBe(200);

    // Cannot escalate into /api/admin/*
    const adminCheck = await api().get('/api/admin/pharmacies').set('Authorization', impHeader);
    expect(adminCheck.status).toBe(403);

    // Cannot change customer password while impersonating
    const pwCheck = await api()
      .put('/api/auth/change-password')
      .set('Authorization', impHeader)
      .send({ currentPassword: 'Password@123', newPassword: 'NewPassword@123' });
    expect(pwCheck.status).toBe(403);

    // Audit log recorded
    const logs = await ActivityLog.find({
      pharmacyId: tenant.pharmacy._id,
      action: 'Support impersonation started',
    });
    expect(logs.length).toBe(1);
    expect(logs[0].details).toContain('ops@platform.np');
  });
});
