import { describe, it, expect } from 'vitest';
import {
  calculateCartTotals,
  DEFAULT_ESTIMATE_DISCLAIMER,
  getActiveDisclaimer,
  validateSplitTender,
} from '@/utils/billing';
import { buildReceiptHtml, buildWhatsappText, escHtml } from '@/utils/printBill';
import { buildDynamicPaymentQrPayload, crc16Ccitt, parseEmvTlvTags } from '@/utils/qrPayment';
import { adToBsParts } from '@/utils/bsDate';

describe('Billing math & non-IRD estimate rules', () => {
  it('avoids floating-point drift using integer paisa math and clamps oversized discount', () => {
    const totals = calculateCartTotals(
      [
        { medicineName: 'ORS', unitPrice: 0.1, quantity: 3 },
        { medicineName: 'Bandage', unitPrice: 19.99, quantity: 1 },
      ],
      { discount: 999, vatEnabled: false },
    );
    expect(totals.subtotal).toBe(20.29);
    expect(totals.discount).toBe(20.29);
    expect(totals.taxAmount).toBe(0);
    expect(totals.total).toBe(0);
  });

  it('applies 13% VAT only to non-exempt items when vatEnabled is true', () => {
    const totals = calculateCartTotals(
      [
        { medicineName: 'Paracetamol 500mg', category: 'essential', unitPrice: 100, quantity: 1 },
        { medicineName: 'BP Monitor', category: 'medical-device', unitPrice: 1000, quantity: 1 },
      ],
      { discount: 0, vatEnabled: true },
    );
    expect(totals.exemptAmount).toBe(100);
    expect(totals.taxableAmount).toBe(1000);
    expect(totals.taxAmount).toBe(130);
    expect(totals.total).toBe(1230);
  });

  it('defaults to non-IRD estimate disclaimer unless VAT invoice mode is active', () => {
    expect(getActiveDisclaimer({ vatEnabled: false }, false)).toBe(DEFAULT_ESTIMATE_DISCLAIMER);
    expect(getActiveDisclaimer({ vatEnabled: true }, true)).toBe(DEFAULT_ESTIMATE_DISCLAIMER);
    expect(getActiveDisclaimer({ vatEnabled: true }, false).toLowerCase()).toContain('vat invoice');
  });

  it('validates split tender sum within 1 paisa tolerance', () => {
    expect(validateSplitTender(100, { cashAmount: 30, digitalAmount: 40, creditAmount: 30 }).valid).toBe(true);
    expect(validateSplitTender(100, { cashAmount: 30, digitalAmount: 40, creditAmount: 20 }).valid).toBe(false);
    expect(validateSplitTender(100, { cashAmount: 30, digitalAmount: 40, creditAmount: 20 }).remaining).toBe(10);
  });
});

describe('Receipt HTML security, non-IRD note, and WhatsApp share', () => {
  it('escapes HTML/script payloads and renders small non-IRD estimate disclaimer', () => {
    const html = buildReceiptHtml(
      {
        isEstimate: true,
        estimateNumber: 'EST-0009',
        customerName: '<script>alert(1)</script>',
        items: [{ medicineName: 'A & B <Tab>', quantity: 2, unitPrice: 15 }],
        subtotal: 30,
        discount: 0,
        total: 30,
        vatEnabled: false,
      },
      { appName: 'Care <Pharma>', billingSettings: { vatEnabled: false } },
    );
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('ESTIMATE SLIP');
    expect(html).toContain(escHtml(DEFAULT_ESTIMATE_DISCLAIMER));
    expect(html).toContain('font-size: 9px');
  });

  it('renders completed non-VAT sales as clean BILL # with quiet disclaimer below', () => {
    const html = buildReceiptHtml(
      {
        invoice: 'INV-0001',
        billType: 'estimate',
        items: [{ medicineName: 'Paracetamol 500mg', quantity: 10, unitPrice: 2 }],
        subtotal: 20,
        discount: 0,
        total: 20,
        vatEnabled: false,
      },
      { businessName: 'City Pharma', billingSettings: { vatEnabled: false } },
    );
    expect(html).toContain('BILL #INV-0001');
    expect(html).not.toContain('ESTIMATE SLIP');
    expect(html).toContain(escHtml(DEFAULT_ESTIMATE_DISCLAIMER));
  });

  it('formats WhatsApp estimate message cleanly with disclaimer', () => {
    const text = buildWhatsappText(
      {
        isEstimate: true,
        estimateNumber: 'EST-0002',
        items: [{ medicineName: 'Cefixime 200', quantity: 1, unitPrice: 120 }],
        total: 120,
        vatEnabled: false,
      },
      { appName: 'Sagarmatha Pharma' },
    );
    expect(text).toContain('*Sagarmatha Pharma*');
    expect(text).toContain('EST-0002');
    expect(text).toContain('not an IRD-registered');
  });
});

describe('EMVCo NepalQR dynamic payload & dual BS/AD dates', () => {
  it('produces valid CRC-16/CCITT and preserves merchant tag when re-encoding static QR', () => {
    const staticBody = '00020101021126280010NPQR.COM.N011001234567895204591253035245802NP5912Sagar Pharma6009KATHMANDU6304';
    const staticQr = `${staticBody}${crc16Ccitt(staticBody)}`;

    const dynamic = buildDynamicPaymentQrPayload({
      merchantCode: staticQr,
      amountNpr: 345.5,
      reference: 'INV-0042',
    });

    const tags = Object.fromEntries(parseEmvTlvTags(dynamic));
    expect(tags['01']).toBe('12'); // dynamic
    expect(tags['54']).toBe('345.50');
    expect(tags['58']).toBe('NP');
    expect(tags['26']).toContain('0123456789');
    expect(dynamic.slice(-4)).toBe(crc16Ccitt(dynamic.slice(0, -4)));
  });

  it('converts known Gregorian date to Bikram Sambat representation', () => {
    const dual = adToBsParts('2026-04-14T10:30:00Z');
    expect(dual.bsFormatted).toMatch(/^2083-\d{2}-\d{2} BS$/);
    expect(dual.adFormatted).toContain('2026-04-14');
  });
});
