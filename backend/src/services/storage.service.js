/**
 * Lightweight Cloudflare R2 (S3-compatible) storage service.
 * Strictly namespaces all objects under `<R2_PREFIX>/` (default: `pharmacypulse/`)
 * so sharing the `pasal-os` bucket never collides with PasalOS files.
 */
const crypto = require('crypto');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getEnv } = require('../config/env');

const ALLOWED_MIME_EXT = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const ALLOWED_FOLDERS = new Set(['logos', 'qr', 'medicines', 'prescriptions', 'attendance', 'general']);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

let cachedClient = null;
let cachedEndpoint = '';

function normalizeR2Endpoint(rawEndpoint = '', bucket = '') {
  const clean = String(rawEndpoint || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  if (bucket && clean.endsWith(`/${bucket}`)) {
    return clean.slice(0, -(bucket.length + 1));
  }
  return clean;
}

function getR2Config() {
  const env = getEnv();
  const bucket = env.r2Bucket || 'pasal-os';
  const endpoint = normalizeR2Endpoint(env.r2Endpoint, bucket);
  const prefix = String(env.r2Prefix || 'pharmacypulse').trim().replace(/^\/+|\/+$/g, '') || 'pharmacypulse';
  const publicUrl = String(env.r2PublicUrl || '').trim().replace(/\/+$/, '');
  const accessKeyId = env.r2AccessKeyId || '';
  const secretAccessKey = env.r2SecretAccessKey || '';
  const region = env.r2Region || 'auto';
  const configured = Boolean(endpoint && accessKeyId && secretAccessKey && publicUrl);
  return { configured, bucket, endpoint, prefix, publicUrl, accessKeyId, secretAccessKey, region };
}

function getS3Client(cfg) {
  if (cachedClient && cachedEndpoint === cfg.endpoint) return cachedClient;
  cachedClient = new S3Client({
    region: cfg.region === 'apac' ? 'auto' : cfg.region,
    endpoint: cfg.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
    },
  });
  cachedEndpoint = cfg.endpoint;
  return cachedClient;
}

function buildObjectKey({ prefix, pharmacyId, folder = 'general', contentType }) {
  const ext = ALLOWED_MIME_EXT[contentType];
  if (!ext) {
    const err = new Error('Only PNG, JPG, WebP, or PDF uploads are allowed.');
    err.statusCode = 400;
    throw err;
  }
  const safeFolder = ALLOWED_FOLDERS.has(folder) ? folder : 'general';
  const tenantPart = String(pharmacyId || 'shared').replace(/[^a-zA-Z0-9_-]/g, '');
  const unique = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}`;
  return `${prefix}/${tenantPart}/${safeFolder}/${unique}.${ext}`;
}

function parseDataUrl(dataUrl) {
  const match = /^data:([a-zA-Z0-9/+.-]+);base64,(.+)$/.exec(String(dataUrl || ''));
  if (!match) {
    const err = new Error('Invalid base64 data URL.');
    err.statusCode = 400;
    throw err;
  }
  const contentType = match[1].toLowerCase();
  if (!ALLOWED_MIME_EXT[contentType]) {
    const err = new Error('Unsupported file type. Use PNG, JPG, WebP, or PDF.');
    err.statusCode = 400;
    throw err;
  }
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_UPLOAD_BYTES) {
    const err = new Error('File size must be between 1 byte and 5 MB.');
    err.statusCode = 400;
    throw err;
  }
  return { contentType, buffer };
}

async function uploadDataUrlToR2(dataUrl, { pharmacyId, folder = 'general' } = {}) {
  const cfg = getR2Config();
  if (!cfg.configured) {
    const err = new Error('Cloudflare R2 storage keys are not configured on this server yet.');
    err.statusCode = 503;
    throw err;
  }
  const { contentType, buffer } = parseDataUrl(dataUrl);
  const key = buildObjectKey({ prefix: cfg.prefix, pharmacyId, folder, contentType });

  await getS3Client(cfg).send(
    new PutObjectCommand({
      Bucket: cfg.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
      CacheControl: 'public, max-age=31536000, immutable',
    }),
  );

  return { key, url: `${cfg.publicUrl}/${key}`, size: buffer.length, contentType };
}

module.exports = {
  normalizeR2Endpoint,
  getR2Config,
  buildObjectKey,
  parseDataUrl,
  uploadDataUrlToR2,
};
