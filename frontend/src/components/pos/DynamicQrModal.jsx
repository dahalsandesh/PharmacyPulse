import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Check, CheckCircle2, Copy, QrCode } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { formatNPR } from '@/utils/formatters';
import { buildDynamicPaymentQrPayload } from '@/utils/qrPayment';

export function QrImage({ value, size = 200, alt = 'Payment QR' }) {
  const [src, setSrc] = useState('');

  useEffect(() => {
    let cancelled = false;
    QRCode.toDataURL(value, { width: size, margin: 1 })
      .then((url) => {
        if (!cancelled) setSrc(url);
      })
      .catch(() => {
        if (!cancelled) setSrc('');
      });
    return () => {
      cancelled = true;
    };
  }, [value, size]);

  if (!src) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-lg border border-gray-200 bg-gray-50 text-xs text-gray-500"
      >
        Generating QR...
      </div>
    );
  }
  return <img src={src} alt={alt} width={size} height={size} className="rounded-lg border border-gray-200 bg-white p-1" />;
}

export function resolvePaymentChannel(paymentMethod, billingSettings = {}, brandName = 'PharmacyPulse') {
  const method = String(paymentMethod || 'qr').toLowerCase();
  if (method === 'esewa') {
    return {
      label: 'eSewa',
      badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
      accountLabel: 'eSewa ID / Mobile',
      accountId: billingSettings.esewaId || '',
      qrImage: billingSettings.esewaQrImage || '',
      providerLabel: 'eSewa',
      hint: 'Customer can scan the eSewa QR or send to the eSewa ID below.',
    };
  }
  if (method === 'khalti') {
    return {
      label: 'Khalti',
      badgeClass: 'bg-purple-50 text-purple-800 border-purple-200',
      accountLabel: 'Khalti ID / Mobile',
      accountId: billingSettings.khaltiId || '',
      qrImage: billingSettings.khaltiQrImage || '',
      providerLabel: 'Khalti',
      hint: 'Customer can scan the Khalti QR or send to the Khalti ID below.',
    };
  }
  return {
    label: billingSettings.qrProviderLabel || 'Fonepay / NepalQR',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    accountLabel: billingSettings.bankAccountName ? `Account (${billingSettings.bankAccountName})` : 'Account / Merchant ID',
    accountId: billingSettings.bankAccountNumber || '',
    qrImage: '',
    providerLabel: billingSettings.qrProviderLabel || 'Fonepay / NepalQR',
    hint: `Scan with Fonepay, eSewa, Khalti, or mobile banking (${brandName}).`,
  };
}

export default function DynamicQrModal({
  isOpen,
  paymentMethod = 'qr',
  brand,
  amountNpr,
  reference,
  busy = false,
  onConfirmPaid,
  onClose,
}) {
  const [copied, setCopied] = useState(false);
  const bs = brand?.billingSettings || {};
  const channel = resolvePaymentChannel(paymentMethod, bs, brand?.appName || 'PharmacyPulse');

  const fallbackPayload = buildDynamicPaymentQrPayload({
    storeName: bs.bankAccountName || brand?.appName || 'PharmacyPulse',
    merchantCode: paymentMethod === 'qr' || paymentMethod === 'split' ? bs.qrMerchantCode : '',
    providerLabel: channel.providerLabel,
    bankAccountNumber: channel.accountId || bs.bankAccountNumber,
    autoFillRemarks: bs.qrAutoFillRemarks ?? true,
    amountNpr,
    reference,
  });

  const handleCopy = async () => {
    if (!channel.accountId) return;
    try {
      await navigator.clipboard.writeText(channel.accountId);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable in restricted browser context
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={`Collect via ${channel.label}`} maxWidth="max-w-sm">
      <div className="flex flex-col items-center space-y-4 py-2 text-center">
        <div className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${channel.badgeClass}`}>
          <QrCode size={14} />
          {channel.label}
        </div>

        <div className="font-display text-3xl font-bold tabular-nums text-gray-900">
          {formatNPR(amountNpr)}
        </div>

        {channel.qrImage ? (
          <img
            src={channel.qrImage}
            alt={`${channel.label} QR`}
            className="h-56 w-56 rounded-xl border border-gray-200 bg-white object-contain p-2 shadow-sm"
          />
        ) : (
          <QrImage value={fallbackPayload} size={220} alt={`${channel.label} QR`} />
        )}

        {channel.accountId ? (
          <div className="flex w-full items-center justify-between gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-left">
            <div className="min-w-0">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                {channel.accountLabel}
              </div>
              <div className="truncate font-mono text-sm font-bold text-gray-900">{channel.accountId}</div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1 rounded-md border border-gray-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
            >
              {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        ) : (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
            Tip: Add your {channel.label} ID / QR image in <strong>Settings & Branding</strong> so customers see your exact payment details.
          </p>
        )}

        <p className="text-xs text-gray-500">
          {channel.hint}
          <br />
          <span className="font-mono text-[11px]">Ref: {reference}</span>
        </p>

        <div className="flex w-full gap-2 pt-1">
          <Button variant="outline" fullWidth onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button fullWidth onClick={onConfirmPaid} isLoading={busy}>
            <CheckCircle2 size={16} className="mr-1.5" />
            Payment Received
          </Button>
        </div>
      </div>
    </Modal>
  );
}
