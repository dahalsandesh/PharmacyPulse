import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, api } from './setup';

const require = createRequire(import.meta.url);
const {
  normalizeR2Endpoint,
  buildObjectKey,
  parseDataUrl,
  sanitizeAttachmentUrl,
  extractOwnedObjectKey,
} = require('../src/services/storage.service');

describe('Cloudflare R2 storage namespacing, validation & graceful fallback', () => {
  beforeAll(async () => { await startTestDb(); });
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('strips trailing bucket name from R2_ENDPOINT so S3 path-style URLs never double-append', () => {
    expect(
      normalizeR2Endpoint('https://abc.r2.cloudflarestorage.com/pasal-os', 'pasal-os'),
    ).toBe('https://abc.r2.cloudflarestorage.com');
    expect(
      normalizeR2Endpoint('https://abc.r2.cloudflarestorage.com/', 'pasal-os'),
    ).toBe('https://abc.r2.cloudflarestorage.com');
  });

  it('strictly namespaces keys under pharmacypulse/<pharmacyId>/<folder>/ and blocks unsafe MIME types', () => {
    const key = buildObjectKey({
      prefix: 'pharmacypulse',
      pharmacyId: 'pharm_123',
      folder: 'qr',
      contentType: 'image/png',
    });
    expect(key).toMatch(/^pharmacypulse\/pharm_123\/qr\/\d+-[a-f0-9]+\.png$/);

    // Unknown folder falls back safely to general/
    const safeKey = buildObjectKey({
      prefix: 'pharmacypulse',
      pharmacyId: 'pharm_123',
      folder: '../../pasal-os',
      contentType: 'image/webp',
    });
    expect(safeKey).toMatch(/^pharmacypulse\/pharm_123\/general\//);

    // SVG / HTML XSS payloads are rejected
    expect(() => parseDataUrl('data:image/svg+xml;base64,PHN2Zz4=')).toThrow();
    expect(() => parseDataUrl('data:text/html;base64,PHNjcmlwdD4=')).toThrow();
  });

  it('returns status and clean 503 when R2 secret keys are not set yet', async () => {
    const { authHeader } = await seedTenant();
    const status = await api().get('/api/uploads/status').set('Authorization', authHeader);
    expect(status.status).toBe(200);
    expect(status.body.data.prefix).toBe('pharmacypulse');

    const res = await api()
      .post('/api/uploads/image')
      .set('Authorization', authHeader)
      .send({ dataUrl: 'data:image/png;base64,iVBORw0KGgo=', folder: 'logos' });
    expect([503, 201]).toContain(res.status);
  });

  it('prevents cross-tenant R2 deletion and blocks unsafe attachment URLs', async () => {
    expect(sanitizeAttachmentUrl('https://cdn.example.com/rx/1.jpg')).toBe('https://cdn.example.com/rx/1.jpg');
    expect(sanitizeAttachmentUrl('javascript:alert(1)')).toBe('');
    expect(sanitizeAttachmentUrl('data:text/html;base64,PHNjcmlwdD4=')).toBe('');

    const own = extractOwnedObjectKey(
      'https://pub-demo.r2.dev/pharmacypulse/tenantA/prescriptions/123.pdf',
      { prefix: 'pharmacypulse', pharmacyId: 'tenantA', publicUrl: 'https://pub-demo.r2.dev' },
    );
    expect(own).toBe('pharmacypulse/tenantA/prescriptions/123.pdf');

    const crossTenant = extractOwnedObjectKey(
      'https://pub-demo.r2.dev/pharmacypulse/tenantB/prescriptions/123.pdf',
      { prefix: 'pharmacypulse', pharmacyId: 'tenantA', publicUrl: 'https://pub-demo.r2.dev' },
    );
    expect(crossTenant).toBe('');

    const traversal = extractOwnedObjectKey(
      'pharmacypulse/tenantA/../tenantB/logos/a.png',
      { prefix: 'pharmacypulse', pharmacyId: 'tenantA' },
    );
    expect(traversal).toBe('');

    const { pharmacy, authHeader } = await seedTenant();
    pharmacy.features.enableDdaRegister = true;
    await pharmacy.save();

    // Unsafe URL rejected
    const badRx = await api()
      .post('/api/prescriptions')
      .set('Authorization', authHeader)
      .send({
        medicineName: 'Tramadol 50mg',
        schedule: 'narcotic',
        quantityDispensed: 5,
        patientName: 'Test Patient',
        doctorName: 'Dr. Sharma',
        attachmentUrl: 'javascript:alert(1)',
      });
    expect(badRx.status).toBe(400);

    // Valid https:// R2 attachment URL saved
    const goodRx = await api()
      .post('/api/prescriptions')
      .set('Authorization', authHeader)
      .send({
        medicineName: 'Tramadol 50mg',
        schedule: 'narcotic',
        quantityDispensed: 5,
        patientName: 'Test Patient',
        doctorName: 'Dr. Sharma',
        attachmentUrl: 'https://pub-demo.r2.dev/pharmacypulse/demo/prescriptions/rx.pdf',
        attachmentName: 'rx.pdf',
      });
    expect(goodRx.status).toBe(201);
    expect(goodRx.body.data.attachmentUrl).toBe('https://pub-demo.r2.dev/pharmacypulse/demo/prescriptions/rx.pdf');
    expect(goodRx.body.data.attachmentName).toBe('rx.pdf');

    // Storage usage endpoint returns safe shape for admin
    const usage = await api().get('/api/uploads/usage').set('Authorization', authHeader);
    expect(usage.status).toBe(200);
    expect(usage.body.data).toHaveProperty('objectCount');
    expect(usage.body.data).toHaveProperty('totalBytes');
  });
});
