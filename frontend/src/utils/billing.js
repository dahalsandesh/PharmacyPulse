/**
 * Pure integer-paisa billing, optional Nepal VAT (13%, OFF by default),
 * non-IRD estimate disclaimer, and split tender helpers for Web POS.
 */

export const DEFAULT_ESTIMATE_DISCLAIMER =
  'Estimate bill only — not an IRD-registered VAT/tax invoice.';
export const DEFAULT_TAX_DISCLAIMER =
  'Computer-generated VAT invoice issued as per Nepal IRD rules.';

const ESSENTIAL_KEYWORDS = [
  'paracetamol', 'ibuprofen', 'aspirin', 'amoxicillin', 'azithromycin',
  'cetirizine', 'cetrizine', 'dextromethorphan', 'salbutamol', 'metformin',
  'atenolol', 'ors', 'oral rehydration', 'insulin', 'adrenaline',
  'epinephrine', 'heparin', 'warfarin', 'digoxin', 'nitroglycerin', 'morphine',
];

export function toPaisa(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
}

export function fromPaisa(paisa) {
  return Math.round(paisa) / 100;
}

export function roundQty(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0;
}

export function isVatExemptItem({ medicineName = '', name = '', category = '', taxExempt } = {}) {
  if (typeof taxExempt === 'boolean') return taxExempt;
  const cat = String(category).toLowerCase();
  if (cat === 'essential' || cat === 'life-saving' || cat === 'exempt') return true;
  const label = String(medicineName || name).toLowerCase();
  return ESSENTIAL_KEYWORDS.some((kw) => label.includes(kw));
}

export function calculateCartTotals(items = [], { discount = 0, vatEnabled = false } = {}) {
  let subtotalPaisa = 0;
  let taxablePaisa = 0;
  let exemptPaisa = 0;
  let taxPaisa = 0;

  const lines = items.map((item) => {
    const qty = Math.max(0, roundQty(item.quantity));
    const unitPaisa = Math.max(0, toPaisa(item.unitPrice));
    const lineSubtotalPaisa = Math.round(unitPaisa * qty);
    const exempt = !vatEnabled || isVatExemptItem(item);
    const lineTaxPaisa = exempt ? 0 : Math.round(lineSubtotalPaisa * 0.13);

    subtotalPaisa += lineSubtotalPaisa;
    if (exempt) exemptPaisa += lineSubtotalPaisa;
    else taxablePaisa += lineSubtotalPaisa;
    taxPaisa += lineTaxPaisa;

    return {
      ...item,
      quantity: qty,
      lineTotal: fromPaisa(lineSubtotalPaisa),
      taxRate: exempt ? 0 : 13,
      taxAmount: fromPaisa(lineTaxPaisa),
    };
  });

  const rawDiscountPaisa = Math.max(0, toPaisa(discount));
  const clampedDiscountPaisa = Math.min(rawDiscountPaisa, subtotalPaisa);

  let adjustedTaxPaisa = taxPaisa;
  if (vatEnabled && clampedDiscountPaisa > 0 && subtotalPaisa > 0 && taxablePaisa > 0) {
    const taxableAfterDiscountPaisa = Math.max(
      0,
      taxablePaisa - Math.round((clampedDiscountPaisa * taxablePaisa) / subtotalPaisa),
    );
    adjustedTaxPaisa = Math.round(taxableAfterDiscountPaisa * 0.13);
  }

  const totalPaisa = subtotalPaisa - clampedDiscountPaisa + adjustedTaxPaisa;

  return {
    lines,
    subtotal: fromPaisa(subtotalPaisa),
    taxableAmount: fromPaisa(taxablePaisa),
    exemptAmount: fromPaisa(exemptPaisa),
    discount: fromPaisa(clampedDiscountPaisa),
    taxAmount: fromPaisa(adjustedTaxPaisa),
    total: fromPaisa(totalPaisa),
    totalDisplay: fromPaisa(totalPaisa).toFixed(2),
    vatEnabled: Boolean(vatEnabled),
  };
}

export function getActiveDisclaimer(billingSettings = {}, isEstimate = false) {
  const vatEnabled = Boolean(billingSettings?.vatEnabled) && !isEstimate;
  if (vatEnabled) return DEFAULT_TAX_DISCLAIMER;
  return billingSettings?.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER;
}

export function validateSplitTender(total, { cashAmount = 0, digitalAmount = 0, creditAmount = 0 } = {}) {
  const totalPaisa = toPaisa(total);
  const cashPaisa = Math.max(0, toPaisa(cashAmount));
  const digitalPaisa = Math.max(0, toPaisa(digitalAmount));
  const creditPaisa = Math.max(0, toPaisa(creditAmount));
  const diffPaisa = totalPaisa - (cashPaisa + digitalPaisa + creditPaisa);
  return {
    valid: Math.abs(diffPaisa) <= 1,
    remaining: fromPaisa(Math.max(0, diffPaisa)),
    overpaid: fromPaisa(Math.max(0, -diffPaisa)),
  };
}
