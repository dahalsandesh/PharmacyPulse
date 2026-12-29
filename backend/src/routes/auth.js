const express = require('express');
const router = express.Router();
const User = require('../models/User');
const { authenticate, generateToken } = require('../middleware/auth');

async function handlePortalLogin(req, res, next, { onlySuperadmin = false } = {}) {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const normalizedEmail = String(email).trim().toLowerCase();
    const user = await User.findOne({ email: normalizedEmail }).populate('pharmacyId', 'name');
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Keep superadmin hidden from the public pharmacy login portal
    if (onlySuperadmin && user.role !== 'superadmin') {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }
    if (!onlySuperadmin && user.role === 'superadmin') {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account deactivated' });
    }

    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const token = generateToken(user._id);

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
      // 400, not 401: the frontend logs the user out on any 401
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
