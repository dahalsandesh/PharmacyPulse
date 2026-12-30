const router = require('express').Router();
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');
const { getBillingSettings, getPharmacyFeatures } = require('../services/billing.service');

router.use(authenticate, checkSubscription);

router.get('/', (req, res) => {
  const branding = req.pharmacy?.branding || {};
  const billingSettings = getBillingSettings(req.pharmacy);
  const featureInfo = getPharmacyFeatures(req.pharmacy);
  res.json({
    success: true,
    data: {
      ...(branding.toObject ? branding.toObject() : branding),
      pharmacyName: req.pharmacy?.name || '',
      billingSettings,
      features: featureInfo.features,
      uiPreferences: featureInfo.uiPreferences,
      effectiveFeatures: featureInfo.effective,
    },
  });
});

router.put('/', authorize('admin'), async (req, res, next) => {
  try {
    const {
      appName = '',
      logo = '',
      primary,
      sidebar,
      address = '',
      phone = '',
      pan = '',
      billingSettings,
      uiPreferences,
    } = req.body;

    const isValidImg = (val) =>
      !val ||
      /^data:image\/(png|jpeg|webp);base64,/.test(val) ||
      /^https:\/\//i.test(val);
    if (!isValidImg(logo)) {
      return res.status(400).json({ success: false, message: 'Logo must be a PNG, JPG or WebP image (or HTTPS URL)' });
    }
    if (billingSettings && (!isValidImg(billingSettings.esewaQrImage) || !isValidImg(billingSettings.khaltiQrImage))) {
      return res.status(400).json({ success: false, message: 'QR images must be PNG, JPG or WebP (or HTTPS URL)' });
    }

    const existingBranding = req.pharmacy.branding || {};
    const whiteLabelEnabled = Boolean(req.pharmacy.features?.enableWhiteLabel);
    req.pharmacy.branding = {
      appName,
      logo,
      address,
      phone,
      pan,
      // Only white-label tenants can override platform theme colors
      primary: whiteLabelEnabled ? (primary || existingBranding.primary) : existingBranding.primary,
      sidebar: whiteLabelEnabled ? (sidebar || existingBranding.sidebar) : existingBranding.sidebar,
    };

    if (billingSettings && typeof billingSettings === 'object') {
      const current = req.pharmacy.billingSettings || {};
      req.pharmacy.billingSettings = {
        vatEnabled:
          billingSettings.vatEnabled !== undefined
            ? Boolean(billingSettings.vatEnabled)
            : Boolean(current.vatEnabled),
        currency: String(billingSettings.currency || current.currency || 'NPR').trim().slice(0, 8),
        estimateDisclaimer: String(
          billingSettings.estimateDisclaimer !== undefined
            ? billingSettings.estimateDisclaimer
            : current.estimateDisclaimer || 'Estimate bill only — not an IRD-registered VAT/tax invoice.',
        ).trim().slice(0, 220),
        receiptFooter: String(
          billingSettings.receiptFooter !== undefined
            ? billingSettings.receiptFooter
            : current.receiptFooter || 'Thank you for visiting! Get well soon.',
        ).trim().slice(0, 200),
        qrProviderLabel: String(
          billingSettings.qrProviderLabel !== undefined
            ? billingSettings.qrProviderLabel
            : current.qrProviderLabel || 'Fonepay / NepalQR',
        ).trim().slice(0, 40),
        qrMerchantCode: String(
          billingSettings.qrMerchantCode !== undefined
            ? billingSettings.qrMerchantCode
            : current.qrMerchantCode || '',
        ).trim().slice(0, 512),
        bankAccountName: String(
          billingSettings.bankAccountName !== undefined
            ? billingSettings.bankAccountName
            : current.bankAccountName || '',
        ).trim().slice(0, 80),
        bankAccountNumber: String(
          billingSettings.bankAccountNumber !== undefined
            ? billingSettings.bankAccountNumber
            : current.bankAccountNumber || '',
        ).trim().slice(0, 60),
        esewaId: String(
          billingSettings.esewaId !== undefined ? billingSettings.esewaId : current.esewaId || '',
        ).trim().slice(0, 40),
        esewaQrImage:
          billingSettings.esewaQrImage !== undefined ? billingSettings.esewaQrImage : (current.esewaQrImage || ''),
        khaltiId: String(
          billingSettings.khaltiId !== undefined ? billingSettings.khaltiId : current.khaltiId || '',
        ).trim().slice(0, 40),
        khaltiQrImage:
          billingSettings.khaltiQrImage !== undefined ? billingSettings.khaltiQrImage : (current.khaltiQrImage || ''),
        showQrOnBill:
          billingSettings.showQrOnBill !== undefined
            ? Boolean(billingSettings.showQrOnBill)
            : (current.showQrOnBill !== undefined ? Boolean(current.showQrOnBill) : true),
        showPanOnBill:
          billingSettings.showPanOnBill !== undefined
            ? Boolean(billingSettings.showPanOnBill)
            : Boolean(current.showPanOnBill),
        qrAutoFillRemarks:
          billingSettings.qrAutoFillRemarks !== undefined
            ? Boolean(billingSettings.qrAutoFillRemarks)
            : (current.qrAutoFillRemarks !== undefined ? Boolean(current.qrAutoFillRemarks) : true),
        useBsDates:
          billingSettings.useBsDates !== undefined
            ? Boolean(billingSettings.useBsDates)
            : (current.useBsDates !== undefined ? Boolean(current.useBsDates) : true),
        allowPriceOverride:
          billingSettings.allowPriceOverride !== undefined
            ? Boolean(billingSettings.allowPriceOverride)
            : Boolean(current.allowPriceOverride),
        expiryWarningDays: Math.min(
          180,
          Math.max(7, parseInt(billingSettings.expiryWarningDays ?? current.expiryWarningDays ?? 30, 10) || 30),
        ),
        expiryLookaheadDays: Math.min(
          365,
          Math.max(
            Math.min(180, Math.max(7, parseInt(billingSettings.expiryWarningDays ?? current.expiryWarningDays ?? 30, 10) || 30)),
            parseInt(billingSettings.expiryLookaheadDays ?? current.expiryLookaheadDays ?? 90, 10) || 90,
          ),
        ),
      };
    }

    if (uiPreferences && typeof uiPreferences === 'object') {
      const currentUi = req.pharmacy.uiPreferences || {};
      req.pharmacy.uiPreferences = {
        showServices: uiPreferences.showServices !== undefined ? Boolean(uiPreferences.showServices) : (currentUi.showServices !== undefined ? Boolean(currentUi.showServices) : true),
        showEstimates: uiPreferences.showEstimates !== undefined ? Boolean(uiPreferences.showEstimates) : (currentUi.showEstimates !== undefined ? Boolean(currentUi.showEstimates) : true),
        showUdharo: uiPreferences.showUdharo !== undefined ? Boolean(uiPreferences.showUdharo) : (currentUi.showUdharo !== undefined ? Boolean(currentUi.showUdharo) : true),
        showLooseDispensing: uiPreferences.showLooseDispensing !== undefined ? Boolean(uiPreferences.showLooseDispensing) : (currentUi.showLooseDispensing !== undefined ? Boolean(currentUi.showLooseDispensing) : true),
      };
    }

    await req.pharmacy.save();
    const featureInfo = getPharmacyFeatures(req.pharmacy);
    res.json({
      success: true,
      data: {
        ...(req.pharmacy.branding.toObject ? req.pharmacy.branding.toObject() : req.pharmacy.branding),
        pharmacyName: req.pharmacy.name,
        billingSettings: getBillingSettings(req.pharmacy),
        features: featureInfo.features,
        uiPreferences: featureInfo.uiPreferences,
        effectiveFeatures: featureInfo.effective,
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
