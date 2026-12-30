/**
 * Validated runtime environment configuration for PharmacyPulse backend.
 */
function getEnv() {
  const isProd = process.env.NODE_ENV === 'production';
  const jwtSecret = process.env.JWT_SECRET;
  if (isProd && (!jwtSecret || jwtSecret.length < 16)) {
    throw new Error('JWT_SECRET must be set to at least 16 characters in production');
  }
  return {
    nodeEnv: process.env.NODE_ENV || 'development',
    port: Number(process.env.PORT || 5000),
    mongoUri: process.env.MONGODB_URI || '',
    jwtSecret: jwtSecret || 'dev-only-insecure-secret-change-me',
    frontendUrl: process.env.FRONTEND_URL || '',
    isVercel: Boolean(process.env.VERCEL),
    // Optional Cloudflare R2 object storage (can share PasalOS bucket with prefix "pharmacypulse/")
    r2Endpoint: process.env.R2_ENDPOINT || '',
    r2Bucket: process.env.R2_BUCKET || 'pharmacypulse',
    r2Prefix: process.env.R2_PREFIX || 'pharmacypulse',
    r2Region: process.env.R2_REGION || 'apac',
    r2PublicUrl: process.env.R2_PUBLIC_URL || '',
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID || '',
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY || '',
  };
}

module.exports = { getEnv };
