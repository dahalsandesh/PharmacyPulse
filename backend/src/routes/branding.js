const router = require('express').Router();
const { authenticate, authorize, checkSubscription } = require('../middleware/auth');
const { getBillingSettings } = require('../services/billing.service');

router.use(authenticate, checkSubscription);

router.get('/', (req, res) => {
  const branding = req.pharmacy?.branding || {};
  const billingSettings = getBillingSettings(req.pharmacy);
  res.json({
    success: true,
    data: {
      ...(branding.toObject ? branding.toObject() : branding),
      pharmacyName: req.pharmacy?.name || '',
      billingSettings,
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
    } = req.body;

    if (logo && !/^data:image\/(png|jpeg|webp);base64,/.test(logo)) {
      return res.status(400).json({ success: false, message: 'Logo must be a PNG, JPG or WebP image' });
    }

    req.pharmacy.branding = { appName, logo, primary, sidebar, address, phone, pan };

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
      };
    }

    await req.pharmacy.save();
    res.json({
      success: true,
      data: {
        ...(req.pharmacy.branding.toObject ? req.pharmacy.branding.toObject() : req.pharmacy.branding),
        pharmacyName: req.pharmacy.name,
        billingSettings: getBillingSettings(req.pharmacy),
      },
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
