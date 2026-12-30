require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cron = require('node-cron');

const { getEnv } = require('./config/env');
const errorHandler = require('./middleware/errorHandler');
const expiryAlertJob = require('./jobs/expiryAlert.job');
const lowStockAlertJob = require('./jobs/lowStockAlert.job');
const dailyReportJob = require('./jobs/dailyReport.job');

let connectPromise = null;

async function ensureDbConnected(mongoUri) {
  if (mongoose.connection.readyState === 1) return;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is not configured');
  }
  if (!connectPromise) {
    connectPromise = mongoose
      .connect(mongoUri, { serverSelectionTimeoutMS: 10000 })
      .catch((err) => {
        connectPromise = null;
        throw err;
      });
  }
  await connectPromise;
}

function createApp() {
  const env = getEnv();
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { 'img-src': ["'self'", 'data:', 'https:'] },
      },
    }),
  );
  const extraOrigins = String(env.frontendUrl || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const allowedOrigins = new Set([
    ...extraOrigins,
    'https://pharmacypulse.vercel.app',
    'http://localhost:5173',
    'http://localhost:5174',
  ]);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin) return cb(null, true); // Allow mobile apps, curl, Postman
        if (allowedOrigins.has(origin) || /\.workers\.dev$/.test(origin)) {
          return cb(null, true);
        }
        return cb(null, false);
      },
      credentials: true,
    }),
  );
  if (env.nodeEnv !== 'test') {
    app.use(morgan('dev'));
  }
  app.use(express.json({ limit: '10mb' }));

  // Health check works without blocking on cold DB connect
  app.get('/api/health', (req, res) => {
    res.json({
      success: true,
      message: 'PharmacyPulse API is running',
      dbState: mongoose.connection.readyState,
      timestamp: new Date(),
    });
  });

  // Ensure MongoDB connection is ready on serverless cold starts before API routes execute
  if (env.nodeEnv !== 'test') {
    app.use('/api', async (req, res, next) => {
      try {
        await ensureDbConnected(env.mongoUri);
        next();
      } catch (err) {
        res.status(503).json({
          success: false,
          message: 'Database temporarily unavailable. Please retry.',
        });
      }
    });
  }

  // Routes
  app.use('/api', require('./middleware/activity'));
  app.use('/api/app', require('./routes/app'));
  app.use('/api/activity', require('./routes/activity'));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/branding', require('./routes/branding'));
  app.use('/api/staff', require('./routes/staff'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api/medicines', require('./routes/medicines'));
  app.use('/api/services', require('./routes/services'));
  app.use('/api/stock', require('./routes/stock'));
  app.use('/api/sales', require('./routes/sales'));
  app.use('/api/estimates', require('./routes/estimates'));
  app.use('/api/customers', require('./routes/customers'));
  app.use('/api/damage', require('./routes/damage'));
  app.use('/api/reports', require('./routes/reports'));
  app.use('/api/suppliers', require('./routes/suppliers'));
  app.use('/api/catalog', require('./routes/catalog'));
  app.use('/api/returns', require('./routes/returns'));
  app.use('/api/notifications', require('./routes/notifications'));
  app.use('/api/attendance', require('./routes/attendance'));
  app.use('/api/shift-close', require('./routes/shiftClose'));
  app.use('/api/prescriptions', require('./routes/prescriptions'));
  app.use('/api/uploads', require('./routes/uploads'));
  app.use('/api/export', require('./routes/export').router);

  // Serve built frontend when running single-server outside Vercel
  const distPath = path.join(__dirname, '../../frontend/dist');
  if (!env.isVercel && fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}

const app = createApp();

if (process.env.NODE_ENV !== 'test') {
  const env = getEnv();

  // Persistent cron jobs only run on dedicated hosts (e.g., Render / VPS), never on Vercel serverless
  if (!env.isVercel) {
    cron.schedule('0 7 * * *', expiryAlertJob, { timezone: 'Asia/Kathmandu' });
    cron.schedule('0 */6 * * *', lowStockAlertJob, { timezone: 'Asia/Kathmandu' });
    cron.schedule('59 23 * * *', dailyReportJob, { timezone: 'Asia/Kathmandu' });
  }

  // Bind port immediately on dedicated hosts (Render/VPS) so health checks respond fast
  if (require.main === module && !env.isVercel) {
    app.listen(env.port, '0.0.0.0', () => {
      console.log(`PharmacyPulse API running on port ${env.port}`);
      console.log(`Environment: ${env.nodeEnv}`);
    });
  }

  if (env.mongoUri) {
    ensureDbConnected(env.mongoUri)
      .then(() => {
        console.log('Connected to MongoDB');
      })
      .catch((err) => {
        console.error('MongoDB connection failed:', err.message);
      });
  }
}

module.exports = app;
module.exports.createApp = createApp;
