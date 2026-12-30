/**
 * Shared Nepal billing & estimate calculation logic (non-IRD default).
 * VAT (13%) is applied ONLY when pharmacy billingSettings.vatEnabled is true
 * and ONLY on taxable items (essential/life-saving medicines stay 0% exempt).
 */
const { toPaisa, fromPaisa, roundQty } = require('../utils/money');

const DEFAULT_ESTIMATE_DISCLAIMER =
  'Estimate bill only — not an IRD-registered VAT/tax invoice.';
const DEFAULT_TAX_DISCLAIMER =
  'Computer-generated VAT invoice issued as per Nepal IRD rules.';

const ESSENTIAL_KEYWORDS = [
  'paracetamol', 'ibuprofen', 'aspirin', 'amoxicillin', 'azithromycin',
  'cetirizine', 'cetrizine', 'dextromethorphan', 'salbutamol', 'metformin',
  'atenolol', 'ors', 'oral rehydration', 'insulin', 'adrenaline',
  'epinephrine', 'heparin', 'warfarin', 'digoxin', 'nitroglycerin', 'morphine',
];

function isVatExemptMedicine({ name = '', category = '', taxExempt }) {
  if (typeof taxExempt === 'boolean') return taxExempt;
  const cat = String(category).toLowerCase();
  if (cat === 'essential' || cat === 'life-saving' || cat === 'exempt') return true;
  const lower = String(name).toLowerCase();
  return ESSENTIAL_KEYWORDS.some((kw) => lower.includes(kw));
}

function computeBillTotals({ items, discount = 0, vatEnabled = false }) {
  let subtotalPaisa = 0;
  let taxablePaisa = 0;
  let exemptPaisa = 0;
  let taxPaisa = 0;

  const computedItems = items.map((item) => {
    const qty = roundQty(item.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      throw new Error(`Invalid quantity for ${item.medicineName || 'item'}`);
    }
    const unitPaisa = toPaisa(item.unitPrice);
    if (unitPaisa < 0) {
      throw new Error(`Invalid unit price for ${item.medicineName || 'item'}`);
    }
    const lineSubtotalPaisa = Math.round(unitPaisa * qty);
    const exempt = !vatEnabled || isVatExemptMedicine({
      name: item.medicineName,
      category: item.category,
      taxExempt: item.taxExempt,
    });
    const lineTaxPaisa = exempt ? 0 : Math.round(lineSubtotalPaisa * 0.13);

    subtotalPaisa += lineSubtotalPaisa;
    if (exempt) exemptPaisa += lineSubtotalPaisa;
    else taxablePaisa += lineSubtotalPaisa;
    taxPaisa += lineTaxPaisa;

    return {
      ...item,
      quantity: qty,
      unitPrice: fromPaisa(unitPaisa),
      taxRate: exempt ? 0 : 13,
      taxAmount: fromPaisa(lineTaxPaisa),
      lineTotal: fromPaisa(lineSubtotalPaisa),
    };
  });

  const discountPaisa = toPaisa(discount || 0);
  if (discountPaisa < 0 || discountPaisa > subtotalPaisa) {
    throw new Error('Discount cannot be negative or exceed subtotal');
  }

  // Apply discount proportionally to tax only when VAT is enabled on taxable goods
  let adjustedTaxPaisa = taxPaisa;
  if (vatEnabled && discountPaisa > 0 && subtotalPaisa > 0 && taxablePaisa > 0) {
    const taxableAfterDiscountPaisa = Math.max(
      0,
      taxablePaisa - Math.round((discountPaisa * taxablePaisa) / subtotalPaisa),
    );
    adjustedTaxPaisa = Math.round(taxableAfterDiscountPaisa * 0.13);
  }

  const totalPaisa = subtotalPaisa - discountPaisa + adjustedTaxPaisa;
  return {
    items: computedItems,
    subtotal: fromPaisa(subtotalPaisa),
    taxableAmount: fromPaisa(taxablePaisa),
    exemptAmount: fromPaisa(exemptPaisa),
    taxAmount: fromPaisa(adjustedTaxPaisa),
    discount: fromPaisa(discountPaisa),
    totalAmount: fromPaisa(totalPaisa),
  };
}

function resolvePaymentSplit(totalAmount, payment = {}) {
  const method = payment.paymentMethod || 'cash';
  const totalPaisa = toPaisa(totalAmount);

  if (method === 'split') {
    const cashPaisa = toPaisa(payment.cashAmount || 0);
    const digitalPaisa = toPaisa(payment.digitalAmount || 0);
    const creditPaisa = toPaisa(payment.creditAmount || 0);
    if (cashPaisa < 0 || digitalPaisa < 0 || creditPaisa < 0) {
      throw new Error('Split payment amounts cannot be negative');
    }
    if (Math.abs(cashPaisa + digitalPaisa + creditPaisa - totalPaisa) > 1) {
      throw new Error('Split payment amounts must equal total bill amount');
    }
    return {
      paymentMethod: method,
      cashAmount: fromPaisa(cashPaisa),
      digitalAmount: fromPaisa(digitalPaisa),
      creditAmount: fromPaisa(creditPaisa),
    };
  }

  if (method === 'cash') {
    return { paymentMethod: method, cashAmount: fromPaisa(totalPaisa), digitalAmount: 0, creditAmount: 0 };
  }
  if (method === 'credit') {
    return { paymentMethod: method, cashAmount: 0, digitalAmount: 0, creditAmount: fromPaisa(totalPaisa) };
  }
  if (['esewa', 'khalti', 'qr', 'card'].includes(method)) {
    return { paymentMethod: method, cashAmount: 0, digitalAmount: fromPaisa(totalPaisa), creditAmount: 0 };
  }
  throw new Error(`Unsupported payment method: ${method}`);
}

function formatBillNumber(prefix, seq) {
  return `${prefix}-${String(seq).padStart(4, '0')}`;
}

function getBillingSettings(pharmacy) {
  const bs = pharmacy?.billingSettings || {};
  const vatEnabled = Boolean(bs.vatEnabled);
  return {
    vatEnabled,
    currency: bs.currency || 'NPR',
    estimateDisclaimer: bs.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER,
    receiptFooter: bs.receiptFooter || 'Thank you for visiting! Get well soon.',
    qrProviderLabel: bs.qrProviderLabel || 'Fonepay / NepalQR',
    qrMerchantCode: bs.qrMerchantCode || '',
    bankAccountName: bs.bankAccountName || pharmacy?.branding?.appName || pharmacy?.name || '',
    bankAccountNumber: bs.bankAccountNumber || '',
    esewaId: bs.esewaId || '',
    esewaQrImage: bs.esewaQrImage || '',
    khaltiId: bs.khaltiId || '',
    khaltiQrImage: bs.khaltiQrImage || '',
    showQrOnBill: bs.showQrOnBill !== undefined ? Boolean(bs.showQrOnBill) : true,
    showPanOnBill: bs.showPanOnBill !== undefined ? Boolean(bs.showPanOnBill) : false,
    qrAutoFillRemarks: bs.qrAutoFillRemarks !== undefined ? Boolean(bs.qrAutoFillRemarks) : true,
    useBsDates: bs.useBsDates !== undefined ? Boolean(bs.useBsDates) : true,
    allowPriceOverride: Boolean(bs.allowPriceOverride),
    expiryWarningDays: Number(bs.expiryWarningDays) || 30,
    expiryLookaheadDays: Number(bs.expiryLookaheadDays) || 90,
    activeDisclaimer: vatEnabled
      ? DEFAULT_TAX_DISCLAIMER
      : (bs.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER),
  };
}

function getPharmacyFeatures(pharmacy) {
  const f = pharmacy?.features || {};
  const ui = pharmacy?.uiPreferences || {};
  const features = {
    enableLooseDispensing: f.enableLooseDispensing !== undefined ? Boolean(f.enableLooseDispensing) : true,
    enableServices: Boolean(f.enableServices),
    enableEstimates: f.enableEstimates !== undefined ? Boolean(f.enableEstimates) : true,
    enableUdharo: f.enableUdharo !== undefined ? Boolean(f.enableUdharo) : true,
    enableQrPayment: f.enableQrPayment !== undefined ? Boolean(f.enableQrPayment) : true,
    enableBarcodeScanner: f.enableBarcodeScanner !== undefined ? Boolean(f.enableBarcodeScanner) : true,
    enableRolePreview: f.enableRolePreview !== undefined ? Boolean(f.enableRolePreview) : true,
    enableWhiteLabel: Boolean(f.enableWhiteLabel),
    enableAttendance: Boolean(f.enableAttendance),
    enableDdaRegister: Boolean(f.enableDdaRegister),
  };
  const uiPreferences = {
    showServices: ui.showServices !== undefined ? Boolean(ui.showServices) : true,
    showEstimates: ui.showEstimates !== undefined ? Boolean(ui.showEstimates) : true,
    showUdharo: ui.showUdharo !== undefined ? Boolean(ui.showUdharo) : true,
    showLooseDispensing: ui.showLooseDispensing !== undefined ? Boolean(ui.showLooseDispensing) : true,
  };
  return {
    features,
    uiPreferences,
    effective: {
      looseDispensing: features.enableLooseDispensing && uiPreferences.showLooseDispensing,
      services: features.enableServices && uiPreferences.showServices,
      estimates: features.enableEstimates && uiPreferences.showEstimates,
      udharo: features.enableUdharo && uiPreferences.showUdharo,
      qrPayment: features.enableQrPayment,
      barcodeScanner: features.enableBarcodeScanner,
      rolePreview: features.enableRolePreview,
      whiteLabel: features.enableWhiteLabel,
      attendance: features.enableAttendance,
      ddaRegister: features.enableDdaRegister,
    },
  };
}

module.exports = {
  DEFAULT_ESTIMATE_DISCLAIMER,
  DEFAULT_TAX_DISCLAIMER,
  isVatExemptMedicine,
  computeBillTotals,
  resolvePaymentSplit,
  formatBillNumber,
  getBillingSettings,
  getPharmacyFeatures,
};
