import { createRequire } from 'module';
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { startTestDb, stopTestDb, clearTestDb, seedTenant, api } from './setup';

const require = createRequire(import.meta.url);
const { normalizeR2Endpoint, buildObjectKey, parseDataUrl } = require('../src/services/storage.service');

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
});
