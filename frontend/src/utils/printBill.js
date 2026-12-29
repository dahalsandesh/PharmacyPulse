/**
 * Safe HTML & WhatsApp receipt/estimate slip generator for 58mm / 80mm thermal rolls.
 * Renders dual BS/AD dates, optional VAT (only when vatEnabled), and the small non-IRD
 * estimate disclaimer underneath whenever the bill is an estimate / non-VAT slip.
 */
import { formatNPR } from '@/utils/formatters';
import { adToBsParts } from '@/utils/bsDate';
import { DEFAULT_ESTIMATE_DISCLAIMER, getActiveDisclaimer } from '@/utils/billing';

export function escHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[c]);
}

export function buildWhatsappText(bill, brand = {}) {
  const isQuoteOnly = !bill.invoice && (Boolean(bill.estimateNumber) || bill.billType === 'estimate');
  const title = bill.vatEnabled && !isQuoteOnly
    ? `Tax Invoice #${bill.invoice || ''}`
    : isQuoteOnly
      ? `Estimate #${bill.estimateNumber || ''}`
      : `Bill #${bill.invoice || ''}`;
  const shopName = bill.pharmacy || brand.businessName || brand.appName || 'PharmacyPulse';
  const disclaimer = bill.taxDisclaimer || getActiveDisclaimer(brand.billingSettings, bill.isEstimate);

  const lines = [
    `*${shopName}* — ${title}`,
    ...(bill.customerName ? [`Customer: ${bill.customerName}`] : []),
    '',
    ...(bill.items || []).map(
      (i) => `- ${i.medicineName} x${i.quantity} = NPR ${(Number(i.unitPrice) * Number(i.quantity)).toFixed(2)}`,
    ),
    '',
    ...(Number(bill.discount) > 0 ? [`Discount: -NPR ${Number(bill.discount).toFixed(2)}`] : []),
    ...(bill.vatEnabled && Number(bill.taxAmount) > 0 ? [`VAT (13%): NPR ${Number(bill.taxAmount).toFixed(2)}`] : []),
    `*Total: NPR ${Number(bill.total ?? bill.totalAmount ?? 0).toFixed(2)}*`,
    ...(bill.payment ? [`Payment: ${String(bill.payment).toUpperCase()}`] : []),
    '',
    brand.billingSettings?.receiptFooter || 'Thank you for visiting!',
    `_${disclaimer}_`,
  ];
  return lines.join('\n');
}

export function buildReceiptHtml(bill, brand = {}, paperWidth = '80mm') {
  const billingSettings = brand.billingSettings || {};
  const isQuoteOnly = !bill.invoice && (Boolean(bill.estimateNumber) || bill.billType === 'estimate');
  const isNonVat = isQuoteOnly || !bill.vatEnabled;
  const docLabel = bill.vatEnabled && !isQuoteOnly ? 'TAX INVOICE' : isQuoteOnly ? 'ESTIMATE SLIP' : 'BILL';
  const docNumber = bill.invoice || bill.estimateNumber || '';
  const dual = adToBsParts(bill.dateRaw || new Date());
  const widthCss = paperWidth === '58mm' ? '52mm' : '72mm';
  const disclaimer = bill.taxDisclaimer || (isNonVat
    ? (billingSettings.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER)
    : getActiveDisclaimer(billingSettings, false));

  const rows = (bill.items || [])
    .map(
      (i) => `
      <tr>
        <td>${escHtml(i.medicineName)}<br><small>${escHtml(i.quantity)} x ${escHtml(formatNPR(i.unitPrice))}</small></td>
        <td style="text-align:right;vertical-align:top">${escHtml(formatNPR(Number(i.quantity) * Number(i.unitPrice)))}</td>
      </tr>`,
    )
    .join('');

  const subtotalVal = Number(bill.subtotal ?? bill.total ?? 0);
  const discountVal = Number(bill.discount || 0);
  const taxVal = Number(bill.taxAmount ?? bill.gst ?? 0);
  const totalVal = Number(bill.total ?? bill.totalAmount ?? 0);
  const metaLines = [
    brand.address,
    brand.phone ? `Tel: ${brand.phone}` : '',
    billingSettings.showPanOnBill && brand.pan
      ? (bill.vatEnabled ? `PAN/VAT: ${brand.pan}` : `PAN: ${brand.pan}`)
      : '',
  ]
    .filter(Boolean)
    .map(escHtml)
    .join('<br>');

  const payLower = String(bill.payment || '').toLowerCase();
  const walletNote =
    billingSettings.showQrOnBill !== false && payLower === 'esewa' && billingSettings.esewaId
      ? `<div class="center" style="font-size:10px;margin-top:4px">eSewa ID: ${escHtml(billingSettings.esewaId)}</div>`
      : billingSettings.showQrOnBill !== false && payLower === 'khalti' && billingSettings.khaltiId
        ? `<div class="center" style="font-size:10px;margin-top:4px">Khalti ID: ${escHtml(billingSettings.khaltiId)}</div>`
        : '';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>${escHtml(docLabel)} ${escHtml(docNumber)}</title>
  <style>
    @page { margin: 3mm; }
    body { font: 11px/1.35 ui-monospace, SFMono-Regular, Menlo, monospace; max-width: ${widthCss}; margin: 0 auto; padding: 3mm; color: #111; }
    .center { text-align: center; }
    .sep { border-top: 1px dashed #666; margin: 6px 0; }
    table { width: 100%; border-collapse: collapse; }
    td { padding: 3px 0; border-bottom: 1px dotted #ccc; }
    .totals td { border: 0; padding: 2px 0; }
    .grand td { font-size: 13px; font-weight: 700; padding-top: 4px; border-top: 1px dashed #333; }
    .disclaimer { font-size: 9px; color: #555; margin-top: 6px; line-height: 1.3; }
  </style>
</head>
<body>
  <div class="center">
    ${brand.receiptLogo ? `<div style="margin-bottom:4px"><img src="${escHtml(brand.receiptLogo)}" style="max-height:36px;max-width:120px;object-fit:contain" /></div>` : ''}
    <div style="font-size:14px;font-weight:700;text-transform:uppercase">${escHtml(bill.pharmacy || brand.businessName || brand.appName || 'PharmacyPulse')}</div>
    ${metaLines ? `<div style="font-size:10px">${metaLines}</div>` : ''}
    <div style="margin-top:4px;font-weight:700">${escHtml(docLabel)} ${docNumber ? `#${escHtml(docNumber)}` : ''}</div>
    ${billingSettings.useBsDates !== false && dual.bsFormatted ? `<div style="font-size:10px">${escHtml(dual.bsFormatted)}</div>` : ''}
    <div style="font-size:10px;color:#444">${escHtml(bill.date || dual.adFormatted)}</div>
    ${bill.customerName ? `<div style="font-size:10px">Customer: ${escHtml(bill.customerName)}</div>` : ''}
    ${bill.payment ? `<div style="font-size:10px">Payment: ${escHtml(String(bill.payment).toUpperCase())}</div>` : ''}
  </div>
  <div class="sep"></div>
  <table>${rows}</table>
  <table class="totals" style="margin-top:6px">
    <tr><td>Subtotal</td><td style="text-align:right">${escHtml(formatNPR(subtotalVal))}</td></tr>
    ${discountVal > 0 ? `<tr><td>Discount</td><td style="text-align:right">-${escHtml(formatNPR(discountVal))}</td></tr>` : ''}
    ${bill.vatEnabled && taxVal > 0 ? `<tr><td>VAT (13%)</td><td style="text-align:right">${escHtml(formatNPR(taxVal))}</td></tr>` : ''}
    <tr class="grand"><td>TOTAL</td><td style="text-align:right">${escHtml(formatNPR(totalVal))}</td></tr>
  </table>
  <div class="sep"></div>
  ${walletNote}
  <div class="center">
    <div style="font-size:10px">${escHtml(billingSettings.receiptFooter || 'Thank you for visiting!')}</div>
    <p class="disclaimer">${escHtml(disclaimer)}</p>
    ${brand?.effectiveFeatures?.whiteLabel ? '' : '<div style="font-size:9px;color:#666;margin-top:4px">Powered by स्वास्थ्यSync</div>'}
  </div>
</body>
</html>`;
}

export function printBill(bill, brand = {}, paperWidth = '80mm') {
  const win = window.open('', '_blank', 'width=390,height=660');
  if (!win) return false;
  win.document.write(buildReceiptHtml(bill, brand, paperWidth));
  win.document.close();
  setTimeout(() => {
    win.focus();
    win.print();
  }, 350);
  return true;
}
