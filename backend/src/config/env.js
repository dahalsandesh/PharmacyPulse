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
  };
}

module.exports = { getEnv };
