import { formatNPR } from '@/utils/formatters';

const esc = (v) => String(v ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function printBill(bill, brand) {
  const win = window.open('', '_blank', 'width=380,height=640');
  if (!win) return false;
  const logo = new URL(brand.logo, window.location.origin).href;
  const rows = bill.items.map((i) => `<tr><td>${esc(i.medicineName)}<br>${i.quantity} x ${formatNPR(i.unitPrice)}</td><td>${formatNPR(i.quantity * i.unitPrice)}</td></tr>`).join('');
  win.document.write(`<!doctype html><meta charset="utf-8"><title>Bill ${esc(bill.invoice)}</title>
<style>body{font:12px sans-serif;max-width:72mm;margin:0 auto;padding:4mm;text-align:center}img{height:40px}table{width:100%;border-collapse:collapse;text-align:left}td{padding:3px 0;border-bottom:1px dashed #999}td+td{text-align:right}</style>
<img src="${esc(logo)}" alt=""><h3>${esc(bill.pharmacy || brand.appName)}</h3>
<div>${[brand.address, brand.phone, brand.pan && `PAN/VAT: ${brand.pan}`].filter(Boolean).map(esc).join('<br>')}</div>
<p>${esc(bill.invoice)}<br>${esc(bill.date)}<br>Paid by: ${esc(bill.payment)}</p>
<table>${rows}${bill.gst ? `<tr><td>GST</td><td>${formatNPR(bill.gst)}</td></tr>` : ''}<tr><td>Discount</td><td>${formatNPR(bill.discount)}</td></tr><tr><td><b>Total</b></td><td><b>${formatNPR(bill.total)}</b></td></tr></table><p>Thank you</p>`);
  win.document.close();
  setTimeout(() => { win.focus(); win.print(); }, 500);
  return true;
}
