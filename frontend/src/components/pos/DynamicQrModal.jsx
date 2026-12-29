import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, QrCode } from 'lucide-react';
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

export default function DynamicQrModal({
  isOpen,
  brand,
  amountNpr,
  reference,
  busy = false,
  onConfirmPaid,
  onClose,
}) {
  const bs = brand?.billingSettings || {};
  const payload = buildDynamicPaymentQrPayload({
    storeName: bs.bankAccountName || brand?.appName || 'PharmacyPulse',
    merchantCode: bs.qrMerchantCode,
    providerLabel: bs.qrProviderLabel || 'Fonepay / NepalQR',
    bankAccountNumber: bs.bankAccountNumber,
    autoFillRemarks: bs.qrAutoFillRemarks ?? true,
    amountNpr,
    reference,
  });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Dynamic Payment QR" maxWidth="max-w-sm">
      <div className="flex flex-col items-center space-y-4 py-2 text-center">
        <div className="flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
          <QrCode size={14} />
          {bs.qrProviderLabel || 'Fonepay / NepalQR'}
        </div>
        <div className="text-3xl font-bold text-gray-900 tabular-nums">{formatNPR(amountNpr)}</div>
        <QrImage value={payload} size={220} alt="Dynamic Payment QR" />
        <p className="text-xs text-gray-500">
          Scan with Fonepay, eSewa, Khalti, or any NepalQR mobile banking app.
          <br />
          <span className="font-mono text-[11px]">Ref: {reference}</span>
        </p>
        <div className="flex w-full gap-2 pt-2">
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
