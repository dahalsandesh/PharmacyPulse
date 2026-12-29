import React, { useState } from 'react';
import { MessageCircle, Printer } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { QrImage, resolvePaymentChannel } from '@/components/pos/DynamicQrModal';
import { adToBsParts } from '@/utils/bsDate';
import { DEFAULT_ESTIMATE_DISCLAIMER, getActiveDisclaimer } from '@/utils/billing';
import { formatNPR } from '@/utils/formatters';
import { buildWhatsappText, printBill } from '@/utils/printBill';
import { buildDynamicPaymentQrPayload } from '@/utils/qrPayment';

export default function ThermalSlipModal({ bill, brand, onClose }) {
  const [paperWidth, setPaperWidth] = useState('80mm');
  if (!bill) return null;

  const bs = brand?.billingSettings || {};
  const isQuoteOnly = !bill.invoice && (Boolean(bill.estimateNumber) || bill.billType === 'estimate');
  const isNonVat = isQuoteOnly || !bill.vatEnabled;
  const docLabel = bill.vatEnabled && !isQuoteOnly ? 'TAX INVOICE' : isQuoteOnly ? 'ESTIMATE SLIP' : 'BILL';
  const docNo = bill.invoice || bill.estimateNumber || '';
  const dual = adToBsParts(bill.dateRaw || new Date());
  const totalAmount = Number(bill.total ?? bill.totalAmount ?? 0);
  const subtotalAmount = Number(bill.subtotal ?? totalAmount);
  const discountAmount = Number(bill.discount || 0);
  const taxAmount = Number(bill.taxAmount ?? bill.gst ?? 0);
  const digitalAmount = Number(bill.digitalAmount || 0);
  const showPanOnBill = Boolean(bs.showPanOnBill) && Boolean(brand?.pan);
  const hasRealEmvco =
    (!bill.payment || ['qr', 'split'].includes(String(bill.payment).toLowerCase())) &&
    String(bs.qrMerchantCode || '').trim().startsWith('000201');
  const showQrOnBill = bs.showQrOnBill !== false && digitalAmount > 0 && (Boolean(payChannel.qrImage) || hasRealEmvco || Boolean(payChannel.accountId));
  const payChannel = resolvePaymentChannel(bill.payment === 'split' ? 'qr' : bill.payment, bs, brand?.appName);
  const disclaimer =
    bill.taxDisclaimer ||
    (isNonVat ? bs.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER : getActiveDisclaimer(bs, false));

  const waHref = `https://wa.me/?text=${encodeURIComponent(buildWhatsappText(bill, brand))}`;

  return (
    <Modal isOpen={!!bill} onClose={onClose} title={`${docLabel} ${docNo ? `#${docNo}` : ''}`} maxWidth="max-w-md">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs font-semibold">
            {['58mm', '80mm'].map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setPaperWidth(w)}
                className={`rounded-md px-3 py-1 transition ${
                  paperWidth === w ? 'bg-teal-700 text-white' : 'text-gray-600'
                }`}
              >
                {w} Roll
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
            >
              <MessageCircle size={14} />
              WhatsApp
            </a>
            <Button size="sm" onClick={() => printBill(bill, brand, paperWidth)}>
              <Printer size={14} className="mr-1.5" />
              Print
            </Button>
          </div>
        </div>

        <div
          className="mx-auto rounded-lg border border-dashed border-gray-300 bg-white p-4 font-mono text-[12px] text-gray-900 shadow-sm"
          style={{ maxWidth: paperWidth === '58mm' ? '235px' : '320px' }}
        >
          <div className="border-b border-dashed border-gray-300 pb-2 text-center">
            {brand?.receiptLogo && (
              <div className="mb-1 flex justify-center">
                <img src={brand.receiptLogo} alt="" className="h-9 w-9 object-contain" />
              </div>
            )}
            <div className="text-sm font-bold uppercase">{bill.pharmacy || brand?.businessName || brand?.appName || 'PharmacyPulse'}</div>
            {brand?.address && <div className="text-[10px] text-gray-600">{brand.address}</div>}
            {brand?.phone && <div className="text-[10px] text-gray-600">Tel: {brand.phone}</div>}
            {showPanOnBill && <div className="text-[10px] text-gray-600">PAN{bill.vatEnabled ? '/VAT' : ''}: {brand.pan}</div>}
            <div className="mt-1 font-bold">{docLabel}{docNo ? ` #${docNo}` : ''}</div>
            {bs.useBsDates !== false && dual.bsFormatted && <div className="text-[10px]">{dual.bsFormatted}</div>}
            <div className="text-[10px] text-gray-600">{bill.date || dual.adFormatted}</div>
            {bill.customerName && <div className="text-[10px]">Customer: {bill.customerName}</div>}
            {bill.payment && <div className="text-[10px]">Payment: {String(bill.payment).toUpperCase()}</div>}
          </div>

          <table className="my-2 w-full text-[11px]">
            <thead>
              <tr className="border-b border-dashed border-gray-300 text-left">
                <th className="py-1">Item</th>
                <th className="py-1 text-right">Qty</th>
                <th className="py-1 text-right">Amt</th>
              </tr>
            </thead>
            <tbody>
              {(bill.items || []).map((item, idx) => (
                <tr key={idx}>
                  <td className="py-0.5 pr-1">{item.medicineName}</td>
                  <td className="py-0.5 text-right">{item.quantity}</td>
                  <td className="py-0.5 text-right">{(Number(item.unitPrice) * Number(item.quantity)).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="space-y-0.5 border-t border-dashed border-gray-300 pt-2 text-[11px]">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatNPR(subtotalAmount)}</span>
            </div>
            {discountAmount > 0 && (
              <div className="flex justify-between text-red-600">
                <span>Discount</span>
                <span>-{formatNPR(discountAmount)}</span>
              </div>
            )}
            {bill.vatEnabled && taxAmount > 0 && (
              <div className="flex justify-between text-gray-600">
                <span>VAT (13%)</span>
                <span>{formatNPR(taxAmount)}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-dashed border-gray-300 pt-1 text-xs font-bold">
              <span>TOTAL</span>
              <span>{formatNPR(totalAmount)}</span>
            </div>
          </div>

          {showQrOnBill && (
            <div className="mt-3 flex flex-col items-center">
              {payChannel.qrImage ? (
                <img src={payChannel.qrImage} alt={payChannel.label} className="h-24 w-24 rounded border border-gray-200 bg-white object-contain p-1" />
              ) : hasRealEmvco ? (
                <QrImage
                  value={buildDynamicPaymentQrPayload({
                    storeName: bs.bankAccountName || brand?.businessName || brand?.appName || 'PharmacyPulse',
                    merchantCode: bs.qrMerchantCode,
                    providerLabel: payChannel.providerLabel,
                    bankAccountNumber: payChannel.accountId || bs.bankAccountNumber,
                    autoFillRemarks: bs.qrAutoFillRemarks ?? true,
                    amountNpr: digitalAmount,
                    reference: docNo || 'BILL',
                  })}
                  size={84}
                  alt="Receipt QR"
                />
              ) : null}
              <span className="mt-1 text-[9px] text-gray-500">
                {payChannel.label}{payChannel.accountId ? ` · ${payChannel.accountId}` : ''}
              </span>
            </div>
          )}

          <div className="mt-3 border-t border-dashed border-gray-300 pt-2 text-center">
            <div className="text-[10px] text-gray-700">{bs.receiptFooter || 'Thank you for visiting!'}</div>
            <p className="mt-1.5 text-[9px] leading-snug text-gray-500">{disclaimer}</p>
            {!brand?.effectiveFeatures?.whiteLabel && (
              <div className="mt-1 text-[9px] font-semibold text-gray-500">Powered by स्वास्थ्यSync</div>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
