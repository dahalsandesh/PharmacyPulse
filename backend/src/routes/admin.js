const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Pharmacy = require('../models/Pharmacy');
const PlatformAuditLog = require('../models/PlatformAuditLog');
const { authenticate, authorize, generateToken } = require('../middleware/auth');
const { extractRequestMeta } = require('../utils/requestMeta');

// All admin routes require superadmin
router.use(authenticate, authorize('superadmin'));

async function logPlatformEvent(req, payload) {
  const meta = extractRequestMeta(req);
  return PlatformAuditLog.create({
    actorId: req.user._id,
    actorName: req.user.name,
    actorEmail: req.user.email,
    actorRole: req.user.role,
    status: 'success',
    ...meta,
    ...payload,
  }).catch((err) => console.error('Platform audit log failed:', err.message));
}

// ============ AUDIT LOGS (SUPERADMIN ONLY) ============

// GET /api/admin/audit-logs
router.get('/audit-logs', async (req, res, next) => {
  try {
    const { category, pharmacyId, search, page = 1, limit = 50 } = req.query;
    const query = {};
    if (category) query.category = category;
    if (pharmacyId) query.targetPharmacyId = pharmacyId;
    if (search) {
      const escaped = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { action: { $regex: escaped, $options: 'i' } },
        { details: { $regex: escaped, $options: 'i' } },
        { actorEmail: { $regex: escaped, $options: 'i' } },
        { targetEmail: { $regex: escaped, $options: 'i' } },
        { ip: { $regex: escaped, $options: 'i' } },
      ];
    }

    const safePage = Math.max(1, parseInt(page, 10) || 1);
    const safeLimit = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
    const [total, logs] = await Promise.all([
      PlatformAuditLog.countDocuments(query),
      PlatformAuditLog.find(query)
        .sort({ createdAt: -1 })
        .skip((safePage - 1) * safeLimit)
        .limit(safeLimit)
        .populate('targetPharmacyId', 'name'),
    ]);

    res.json({
      success: true,
      data: logs,
      pagination: { total, page: safePage, limit: safeLimit, pages: Math.ceil(total / safeLimit) },
    });
  } catch (err) {
    next(err);
  }
});

// ============ PHARMACIES ============

// GET /api/admin/pharmacies
router.get('/pharmacies', async (req, res, next) => {
  try {
    const pharmacies = await Pharmacy.find().sort({ createdAt: -1 });
    const results = await Promise.all(
      pharmacies.map(async (p) => {
        const userCount = await User.countDocuments({ pharmacyId: p._id });
        return { ...p.toObject(), userCount };
      }),
    );
    res.json({ success: true, data: results });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/pharmacies — Optionally creates primary Owner/Admin account in one step
router.post('/pharmacies', async (req, res, next) => {
  try {
    const {
      name,
      address,
      phone,
      email,
      ownerName,
      subscription,
      features,
      adminEmail,
      adminPassword,
      adminName,
    } = req.body;
    if (!name) {
      return res.status(400).json({ success: false, message: 'Pharmacy name is required' });
    }

    const wantAdmin = Boolean(adminEmail && String(adminEmail).trim());
    if (wantAdmin) {
      const normalized = String(adminEmail).trim().toLowerCase();
      if (!adminPassword || String(adminPassword).length < 6) {
        return res.status(400).json({ success: false, message: 'Owner/Admin password must be at least 6 characters' });
      }
      if (await User.findOne({ email: normalized })) {
        return res.status(409).json({ success: false, message: 'Owner/Admin email already in use' });
      }
    }

    const pharmacy = await Pharmacy.create({
      name,
      address,
      phone,
      email,
      ownerName,
      subscription: subscription || { plan: 'free', isActive: true },
      ...(features && typeof features === 'object' ? { features } : {}),
    });

    let createdAdmin = null;
    if (wantAdmin) {
      createdAdmin = await User.create({
        name: String(adminName || ownerName || `${name} Owner`).trim(),
        email: String(adminEmail).trim().toLowerCase(),
        password: String(adminPassword),
        role: 'admin',
        pharmacyId: pharmacy._id,
      });
    }

    await logPlatformEvent(req, {
      category: 'pharmacy',
      action: 'Pharmacy created',
      targetPharmacyId: pharmacy._id,
      targetPharmacyName: pharmacy.name,
      details: `Created pharmacy ${pharmacy.name} (${pharmacy.subscription?.plan || 'free'})${createdAdmin ? ` + owner ${createdAdmin.email}` : ''}`,
    });

    res.status(201).json({ success: true, data: pharmacy, owner: createdAdmin });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/pharmacies/:id
router.put('/pharmacies/:id', async (req, res, next) => {
  try {
    const { name, address, phone, email, ownerName, subscription, isActive, features } = req.body;
    const pharmacy = await Pharmacy.findById(req.params.id);
    if (!pharmacy) {
      return res.status(404).json({ success: false, message: 'Pharmacy not found' });
    }

    if (name !== undefined) pharmacy.name = name;
    if (address !== undefined) pharmacy.address = address;
    if (phone !== undefined) pharmacy.phone = phone;
    if (email !== undefined) pharmacy.email = email;
    if (ownerName !== undefined) pharmacy.ownerName = ownerName;
    if (isActive !== undefined) pharmacy.isActive = isActive;

    if (subscription) {
      if (subscription.plan !== undefined) pharmacy.subscription.plan = subscription.plan;
      if (subscription.startDate !== undefined) pharmacy.subscription.startDate = subscription.startDate;
      if (subscription.endDate !== undefined) pharmacy.subscription.endDate = subscription.endDate;
      if (subscription.isActive !== undefined) pharmacy.subscription.isActive = subscription.isActive;
    }

    if (features && typeof features === 'object') {
      const allowedKeys = [
        'enableLooseDispensing',
        'enableServices',
        'enableEstimates',
        'enableUdharo',
        'enableQrPayment',
        'enableBarcodeScanner',
        'enableRolePreview',
        'enableWhiteLabel',
        'enableAttendance',
        'enableDdaRegister',
      ];
      pharmacy.features = pharmacy.features || {};
      for (const k of allowedKeys) {
        if (features[k] !== undefined) pharmacy.features[k] = Boolean(features[k]);
      }
    }

    await pharmacy.save();

    await logPlatformEvent(req, {
      category: 'pharmacy',
      action: 'Pharmacy updated',
      targetPharmacyId: pharmacy._id,
      targetPharmacyName: pharmacy.name,
      details: `plan=${pharmacy.subscription?.plan}, active=${pharmacy.subscription?.isActive}`,
    });

    res.json({ success: true, data: pharmacy });
  } catch (err) {
    next(err);
  }
});

// GET /api/admin/pharmacies/:id
router.get('/pharmacies/:id', async (req, res, next) => {
  try {
    const pharmacy = await Pharmacy.findById(req.params.id);
    if (!pharmacy) {
      return res.status(404).json({ success: false, message: 'Pharmacy not found' });
    }
    const users = await User.find({ pharmacyId: pharmacy._id }).select('-password');
    res.json({ success: true, data: { ...pharmacy.toObject(), users } });
  } catch (err) {
    next(err);
  }
});

// ============ USERS ============

// GET /api/admin/users
router.get('/users', async (req, res, next) => {
  try {
    const query = {};
    if (req.query.pharmacyId) query.pharmacyId = req.query.pharmacyId;
    if (req.query.role) query.role = req.query.role;

    const users = await User.find(query)
      .populate('pharmacyId', 'name')
      .select('-password')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: users });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/users
router.post('/users', async (req, res, next) => {
  try {
    const { name, email, password, role, pharmacyId } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password required' });
    }
    if (role !== 'superadmin' && !pharmacyId) {
      return res.status(400).json({ success: false, message: 'Pharmacy ID required for non-superadmin users' });
    }

    const existingUser = await User.findOne({ email: String(email).trim().toLowerCase() });
    if (existingUser) {
      return res.status(409).json({ success: false, message: 'Email already in use' });
    }

    const user = await User.create({
      name,
      email: String(email).trim().toLowerCase(),
      password,
      role: role || 'staff',
      pharmacyId: role === 'superadmin' ? null : pharmacyId,
    });

    await logPlatformEvent(req, {
      category: 'user',
      action: 'User created',
      targetPharmacyId: user.pharmacyId,
      targetUserId: user._id,
      targetEmail: user.email,
      details: `Created ${user.role} account ${user.email}`,
    });

    res.status(201).json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/users/:id
router.put('/users/:id', async (req, res, next) => {
  try {
    const { name, email, role, pharmacyId, isActive, password } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    if (name !== undefined) user.name = name;
    if (email !== undefined) user.email = String(email).trim().toLowerCase();
    if (role !== undefined) user.role = role;
    if (pharmacyId !== undefined) user.pharmacyId = pharmacyId;
    if (isActive !== undefined) user.isActive = isActive;
    if (password) user.password = password;

    await user.save();

    await logPlatformEvent(req, {
      category: 'user',
      action: password ? 'User password reset' : 'User updated',
      targetPharmacyId: user.pharmacyId,
      targetUserId: user._id,
      targetEmail: user.email,
      details: `role=${user.role}, active=${user.isActive}`,
    });

    res.json({ success: true, data: user });
  } catch (err) {
    next(err);
  }
});

// POST /api/admin/pharmacies/:id/impersonate — SuperAdmin-only audited support session (NEVER logged in tenant ActivityLog)
router.post('/pharmacies/:id/impersonate', async (req, res, next) => {
  try {
    const pharmacy = await Pharmacy.findById(req.params.id);
    if (!pharmacy) {
      return res.status(404).json({ success: false, message: 'Pharmacy not found' });
    }

    let targetUser = null;
    if (req.body?.userId) {
      targetUser = await User.findOne({
        _id: req.body.userId,
        pharmacyId: pharmacy._id,
        role: { $ne: 'superadmin' },
      }).populate('pharmacyId', 'name');
    } else {
      targetUser =
        (await User.findOne({ pharmacyId: pharmacy._id, role: 'admin', isActive: true }).populate('pharmacyId', 'name')) ||
        (await User.findOne({ pharmacyId: pharmacy._id, role: { $ne: 'superadmin' }, isActive: true }).populate('pharmacyId', 'name'));
    }

    if (!targetUser) {
      return res.status(404).json({
        success: false,
        message: 'No active admin or staff user found in this pharmacy. Create one first.',
      });
    }

    const token = generateToken(
      targetUser._id,
      { isImpersonation: true, impersonatedBy: req.user._id },
      '2h',
    );

    await logPlatformEvent(req, {
      category: 'impersonation',
      action: 'Support impersonation started',
      targetPharmacyId: pharmacy._id,
      targetPharmacyName: pharmacy.name,
      targetUserId: targetUser._id,
      targetEmail: targetUser.email,
      details: `Signed in as ${targetUser.name} (${targetUser.email}, ${targetUser.role})`,
    });

    res.json({
      success: true,
      data: {
        token,
        expiresIn: '2h',
        impersonation: true,
        user: {
          _id: targetUser._id,
          name: targetUser.name,
          email: targetUser.email,
          role: targetUser.role,
          pharmacyId: targetUser.pharmacyId,
          isActive: targetUser.isActive,
          isImpersonation: true,
          impersonatedBy: {
            _id: req.user._id,
            name: req.user.name,
            email: req.user.email,
          },
        },
      },
    });
  } catch (err) {
    next(err);
  }
});

// ============ MOBILE APP UPDATES ============
const AppConfig = require('../models/AppConfig');

// GET /api/admin/app-config
router.get('/app-config', async (req, res, next) => {
  try {
    const key = String(req.query.platform || 'mobile_android').trim();
    const cfg = await AppConfig.findOne({ key }).lean();
    res.json({
      success: true,
      data: cfg || {
        key,
        latestVersionCode: 1,
        latestVersionName: '1.0.0',
        minSupportedVersionCode: 1,
        forceUpdate: false,
        downloadUrl: '',
        releaseNotes: '',
      },
    });
  } catch (err) {
    next(err);
  }
});

// PUT /api/admin/app-config
router.put('/app-config', async (req, res, next) => {
  try {
    const key = String(req.body.platform || 'mobile_android').trim();
    const latestVersionCode = Math.max(1, parseInt(req.body.latestVersionCode, 10) || 1);
    const minSupportedVersionCode = Math.min(
      latestVersionCode,
      Math.max(1, parseInt(req.body.minSupportedVersionCode, 10) || 1),
    );
    const latestVersionName = String(req.body.latestVersionName || '1.0.0').trim().slice(0, 32);
    const downloadUrl = String(req.body.downloadUrl || '').trim().slice(0, 512);
    const releaseNotes = String(req.body.releaseNotes || '').trim().slice(0, 1000);
    const forceUpdate = Boolean(req.body.forceUpdate);

    if (downloadUrl && !/^https:\/\//i.test(downloadUrl)) {
      return res.status(400).json({ success: false, message: 'Download URL must start with https://' });
    }

    const cfg = await AppConfig.findOneAndUpdate(
      { key },
      {
        $set: {
          latestVersionCode,
          latestVersionName,
          minSupportedVersionCode,
          forceUpdate,
          downloadUrl,
          releaseNotes,
          updatedBy: req.user._id,
        },
      },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );

    await logPlatformEvent(req, {
      category: 'security',
      action: 'App update config saved',
      details: `${key} v${latestVersionName} (code ${latestVersionCode}, min ${minSupportedVersionCode}, force=${forceUpdate})`,
    });

    res.json({ success: true, data: cfg });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
