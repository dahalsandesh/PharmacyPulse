require('dotenv').config();
const fs = require('fs');
const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const cron = require('node-cron');

const errorHandler = require('./middleware/errorHandler');
const expiryAlertJob = require('./jobs/expiryAlert.job');
const lowStockAlertJob = require('./jobs/lowStockAlert.job');
const dailyReportJob = require('./jobs/dailyReport.job');

const app = express();

// Middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: { 'img-src': ["'self'", 'data:', 'https:'] },
  },
}));
app.use(cors({
  origin: [
    process.env.FRONTEND_URL, 
    'https://pharmacypulse.vercel.app',
    'http://localhost:5173', 
    'http://localhost:5174'
  ].filter(Boolean),
  credentials: true,
}));
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));

// Routes
app.use('/api', require('./middleware/activity'));
app.use('/api/activity', require('./routes/activity'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/branding', require('./routes/branding'));
app.use('/api/staff', require('./routes/staff'));
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/medicines', require('./routes/medicines'));
app.use('/api/stock', require('./routes/stock'));
app.use('/api/sales', require('./routes/sales'));
app.use('/api/damage', require('./routes/damage'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/suppliers', require('./routes/suppliers'));
app.use('/api/catalog', require('./routes/catalog'));
app.use('/api/returns', require('./routes/returns'));
app.use('/api/notifications', require('./routes/notifications'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'PharmacyPulse API is running', timestamp: new Date() });
});

// Serve the built frontend from this server (local / single-server use; Vercel handles this itself)
const distPath = path.join(__dirname, '../../frontend/dist');
if (!process.env.VERCEL && fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

// Error handler
app.use(errorHandler);

// Cron jobs (Asia/Kathmandu timezone)
cron.schedule('0 7 * * *', expiryAlertJob, { timezone: 'Asia/Kathmandu' });
cron.schedule('0 */6 * * *', lowStockAlertJob, { timezone: 'Asia/Kathmandu' });
cron.schedule('59 23 * * *', dailyReportJob, { timezone: 'Asia/Kathmandu' });

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => {
    console.log('✅ Connected to MongoDB Atlas');
    // Start listening only if NOT on Vercel (Vercel handles the execution)
    if (require.main === module && !process.env.VERCEL) {
      const PORT = process.env.PORT || 5000;
      app.listen(PORT, () => {
        console.log(`🚀 PharmacyPulse API running on port ${PORT}`);
        console.log(`📋 Environment: ${process.env.NODE_ENV || 'development'}`);
      });
    }
  })
  .catch(err => {
    console.error('❌ MongoDB connection failed:', err.message);
  });

module.exports = app;

//deploy test