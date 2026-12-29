const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Pharmacy = require('../models/Pharmacy');
const { getEnv } = require('../config/env');

const authenticate = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, getEnv().jwtSecret);

    const user = await User.findById(decoded.userId).select('-password');
    if (!user) {
      return res.status(401).json({ success: false, message: 'User not found' });
    }

    if (!user.isActive) {
      return res.status(403).json({ success: false, message: 'Account deactivated' });
    }

    req.user = user;
    req.isImpersonation = Boolean(decoded.isImpersonation);
    req.impersonatedBy = decoded.impersonatedBy || null;
    next();
  } catch (err) {
    if (err.name === 'JsonWebTokenError' || err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Invalid or expired token' });
    }
    next(err);
  }
};

const authorize = (...roles) => (req, res, next) => {
  if (!roles.includes(req.user.role)) {
    return res.status(403).json({ success: false, message: 'Insufficient permissions' });
  }
  next();
};

const checkSubscription = async (req, res, next) => {
  try {
    if (req.user.role === 'superadmin') return next();

    if (!req.user.pharmacyId) {
      return res.status(403).json({ success: false, message: 'No pharmacy assigned to this user' });
    }

    const pharmacy = await Pharmacy.findById(req.user.pharmacyId);
    if (!pharmacy) {
      return res.status(404).json({ success: false, message: 'Pharmacy not found' });
    }

    // Allow superadmin support impersonation even if a pharmacy is suspended so issues can be debugged
    if (!req.isImpersonation) {
      if (!pharmacy.isActive || !pharmacy.subscription.isActive) {
        return res.status(403).json({
          success: false,
          message: 'Pharmacy subscription is inactive. Contact administrator.',
        });
      }

      if (pharmacy.subscription.endDate && new Date(pharmacy.subscription.endDate) < new Date()) {
        return res.status(403).json({
          success: false,
          message: 'Pharmacy subscription has expired. Contact administrator.',
        });
      }
    }

    req.pharmacy = pharmacy;
    next();
  } catch (err) {
    next(err);
  }
};

const generateToken = (userId, extraClaims = {}, expiresIn = '7d') =>
  jwt.sign({ userId, ...extraClaims }, getEnv().jwtSecret, { expiresIn });

module.exports = { authenticate, authorize, checkSubscription, generateToken };
