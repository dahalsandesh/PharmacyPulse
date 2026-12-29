const express = require('express');
const router = express.Router();
const User = require('../models/User');
const ActivityLog = require('../models/ActivityLog');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const { authenticate, generateToken } = require('../middleware/auth');
const { extractRequestMeta } = require('../utils/requestMeta');

// Lightweight per-IP brute-force guard for the discreet operator console login
const consoleAttempts = new Map();
const MAX_CONSOLE_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;

function isConsoleRateLimited(ip) {
  const rec = consoleAttempts.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.firstAt > WINDOW_MS) {
    consoleAttempts.delete(ip);
    return false;
  }
  return rec.count >= MAX_CONSOLE_FAILURES;
}

function recordConsoleFailure(ip) {
  const now = Date.now();
  const rec = consoleAttempts.get(ip);
  if (!rec || now - rec.firstAt > WINDOW_MS) {
    consoleAttempts.set(ip, { count: 1, firstAt: now });
  } else {
    rec.count += 1;
  }
}

async function handlePortalLogin(req, res, next, { onlySuperadmin = false } = {}) {
  try {
    const { email, password } = req.body;
    const meta = extractRequestMeta(req);

    if (onlySuperadmin && isConsoleRateLimited(meta.ip || 'unknown')) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please wait 15 minutes.',
      });
    }

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).populate('pharmacyId', 'name');

    const failConsoleAudit = (reason) => {
      if (!onlySuperadmin) return;
      recordConsoleFailure(meta.ip || 'unknown');
      PlatformAuditLog.create({
        category: 'auth',
        action: 'Console login failed',
        actorEmail: normalizedEmail,
        details: reason,
        status: 'failed',
        ...meta,
      }).catch(() => {});
    };

    if (!user) {
      failConsoleAudit('Unknown account');
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Keep superadmin hidden from the public pharmacy login portal
    if (onlySuperadmin && user.role !== 'superadmin') {
      failConsoleAudit('Non-superadmin attempted console login');
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    if (!onlySuperadmin && user.role === 'superadmin') {
      PlatformAuditLog.create({
        category: 'auth',
        action: 'Superadmin blocked on public login',
        actorId: user._id,
        actorEmail: user.email,
        actorRole: user.role,
        details: 'Attempted /api/auth/login instead of /platform-console',
        status: 'failed',
        ...meta,
      }).catch(() => {});
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      failConsoleAudit('Account deactivated');
      if (!onlySuperadmin && user.pharmacyId) {
        ActivityLog.create({
          pharmacyId: user.pharmacyId._id || user.pharmacyId,
          actorId: user._id,
          userName: user.name,
          actorEmail: user.email,
          actorRole: user.role,
          category: 'auth',
          severity: 'high',
          status: 'failed',
          method: 'POST',
          path: '/api/auth/login',
          action: 'Blocked login (deactivated account)',
          details: `${user.email} (${user.role})`,
          ...meta,
        }).catch(() => {});
      }
      return res.status(403).json({ success: false, message: 'Account deactivated' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      failConsoleAudit('Incorrect password');
      if (!onlySuperadmin && user.pharmacyId) {
        ActivityLog.create({
          pharmacyId: user.pharmacyId._id || user.pharmacyId,
          actorId: user._id,
          userName: user.name,
          actorEmail: user.email,
          actorRole: user.role,
          category: 'auth',
          severity: 'high',
          status: 'failed',
          method: 'POST',
          path: '/api/auth/login',
          action: 'Failed login (wrong password)',
          details: `${user.email} (${user.role})`,
          ...meta,
        }).catch(() => {});
      }
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token = generateToken(user._id);

    if (user.role === 'superadmin') {
      consoleAttempts.delete(meta.ip || 'unknown');
      PlatformAuditLog.create({
        category: 'auth',
        action: 'Superadmin console login',
        actorId: user._id,
        actorName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        details: 'Signed in via /platform-console',
        status: 'success',
        ...meta,
      }).catch(() => {});
    } else if (user.pharmacyId) {
      ActivityLog.create({
        pharmacyId: user.pharmacyId._id || user.pharmacyId,
        actorId: user._id,
        userName: user.name,
        actorEmail: user.email,
        actorRole: user.role,
        category: 'auth',
        severity: 'low',
        status: 'success',
        method: 'POST',
        path: '/api/auth/login',
        action: 'User signed in',
        details: `${user.email} (${user.role})`,
        ...meta,
      }).catch(() => {});
    }

    res.json({
      success: true,
      data: {
        token,
        user: {
          _id: user._id,
          name: user.name,
          email: user.email,
          role: user.role,
          pharmacyId: user.pharmacyId,
          isActive: user.isActive,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/login — Public pharmacy admin & staff portal (hides superadmin)
router.post('/login', (req, res, next) => handlePortalLogin(req, res, next, { onlySuperadmin: false }));

// POST /api/auth/console-login — Discreet platform superadmin login endpoint
router.post('/console-login', (req, res, next) => handlePortalLogin(req, res, next, { onlySuperadmin: true }));

// GET /api/auth/me
router.get('/me', authenticate, async (req, res) => {
  res.json({
    success: true,
    data: {
      ...(req.user.toJSON ? req.user.toJSON() : req.user),
      isImpersonation: Boolean(req.isImpersonation),
      impersonatedBy: req.impersonatedBy || null,
    },
  });
});

// PUT /api/auth/change-password
router.put('/change-password', authenticate, async (req, res, next) => {
  try {
    if (req.isImpersonation) {
      return res.status(403).json({
        success: false,
        message: 'Cannot change user password during support impersonation',
      });
    }

    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({ success: false, message: 'Current and new password required' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const user = await User.findById(req.user._id);
    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return res.status(400).json({ success: false, message: 'Current password is incorrect' });
    }

    user.password = newPassword;
    await user.save();

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    next(err);
  }
});

// GET /api/auth/pharmacy/users
router.get('/pharmacy/users', authenticate, async (req, res, next) => {
  try {
    if (!req.user.pharmacyId) {
      return res.status(400).json({ success: false, message: 'User not associated with a pharmacy' });
    }
    const users = await User.find({
      pharmacyId: req.user.pharmacyId,
      isActive: true,
      role: { $ne: 'superadmin' },
    }).select('name role');
    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
