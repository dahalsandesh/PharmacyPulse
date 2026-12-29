import React from 'react';
import { FileText, Minus, Plus, QrCode, ShieldCheck, ShoppingCart, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatNPR } from '@/utils/formatters';
import { calculateCartTotals, DEFAULT_ESTIMATE_DISCLAIMER, validateSplitTender } from '@/utils/billing';

const PAYMENT_METHODS = [
  { id: 'cash', label: 'Cash' },
  { id: 'qr', label: 'Fonepay/QR' },
  { id: 'esewa', label: 'eSewa' },
  { id: 'khalti', label: 'Khalti' },
  { id: 'card', label: 'Card' },
  { id: 'credit', label: 'Udharo' },
  { id: 'split', label: 'Split' },
];

export default function PosCartPanel({
  cart,
  brand,
  staffMembers,
  customers,
  soldById,
  onSoldByChange,
  customerId,
  onCustomerChange,
  discountVal,
  onDiscountChange,
  paymentMethod,
  onPaymentMethodChange,
  splitCash,
  onSplitCashChange,
  splitDigital,
  onSplitDigitalChange,
  isSubmitting,
  isSavingEstimate,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onSaveEstimate,
  onOpenQr,
  onCheckout,
}) {
  const vatEnabled = Boolean(brand?.billingSettings?.vatEnabled);
  const totals = calculateCartTotals(cart, { discount: Number(discountVal) || 0, vatEnabled });
  const parsedSplitCash = Number(splitCash) || 0;
  const parsedSplitDigital = Number(splitDigital) || 0;
  const splitRemaining = Math.max(0, Number((totals.total - parsedSplitCash - parsedSplitDigital).toFixed(2)));
  const splitCheck = validateSplitTender(totals.total, {
    cashAmount: parsedSplitCash,
    digitalAmount: parsedSplitDigital,
    creditAmount: splitRemaining,
  });

  const needsQr = paymentMethod === 'qr' || (paymentMethod === 'split' && parsedSplitDigital > 0);
  const qrAmount = paymentMethod === 'qr' ? totals.total : parsedSplitDigital;
  const disclaimer = brand?.billingSettings?.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER;

  return (
    <div className="flex w-full shrink-0 flex-col rounded-xl border border-medstore-border bg-white card-shadow lg:w-[400px]">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <ShoppingCart size={18} className="text-teal-700" />
          Active Bill ({cart.length})
        </h2>
        {cart.length > 0 && (
          <button
            type="button"
            onClick={onClearCart}
            className="flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
          >
            <Trash2 size={13} /> Clear
          </button>
        )}
      </div>

      <div className="max-h-56 flex-1 space-y-2 overflow-y-auto px-3.5 py-2.5">
        {cart.length === 0 ? (
          <p className="py-8 text-center text-xs text-gray-400">
            Scan a barcode or tap a medicine card to start billing.
          </p>
        ) : (
          cart.map((item) => (
            <div key={item.medicineId} className="flex items-center justify-between gap-2 rounded-lg border border-gray-100 bg-gray-50 p-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold text-gray-900">{item.medicineName}</div>
                <div className="text-[11px] text-gray-500">
                  {formatNPR(item.unitPrice)} • {item.availableStock} avail
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onUpdateQty(item.medicineId, Math.max(0.5, Number((item.quantity - 1).toFixed(2))))}
                  className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                >
                  <Minus size={12} />
                </button>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  max={item.availableStock}
                  value={item.quantity}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    if (Number.isFinite(val) && val > 0) onUpdateQty(item.medicineId, val);
                  }}
                  className="h-6 w-12 rounded border border-gray-300 bg-white text-center text-xs font-semibold tabular-nums"
                />
                <button
                  type="button"
                  onClick={() => onUpdateQty(item.medicineId, Math.min(item.availableStock, Number((item.quantity + 1).toFixed(2))))}
                  className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                >
                  <Plus size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveItem(item.medicineId)}
                  className="ml-1 text-gray-400 hover:text-red-500"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="space-y-3 border-t border-gray-100 p-3.5 text-xs">
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-gray-600">
              <Users size={11} /> Customer
            </label>
            <select
              value={customerId}
              onChange={(e) => onCustomerChange(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-2 text-xs"
            >
              <option value="">Walk-in</option>
              {customers.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} {c.udharoBalance > 0 ? `(Due ${c.udharoBalance})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">Sold By</label>
            <select
              value={soldById}
              onChange={(e) => onSoldByChange(e.target.value)}
              className="w-full rounded-lg border border-gray-200 bg-white px-2 text-xs"
            >
              {staffMembers.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-gray-600">Discount (NPR)</span>
          <input
            type="number"
            min="0"
            placeholder="0"
            value={discountVal}
            onChange={(e) => onDiscountChange(e.target.value)}
            className="w-24 rounded-lg border border-gray-200 px-2 text-right font-mono text-red-600"
          />
        </div>

        <div className="space-y-1 rounded-lg bg-gray-50 p-2.5">
          <div className="flex justify-between text-gray-600">
            <span>Subtotal</span>
            <span className="font-mono">{formatNPR(totals.subtotal)}</span>
          </div>
          {totals.discount > 0 && (
            <div className="flex justify-between text-red-600">
              <span>Discount</span>
              <span className="font-mono">-{formatNPR(totals.discount)}</span>
            </div>
          )}
          {vatEnabled && totals.taxAmount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>VAT (13%)</span>
              <span className="font-mono">{formatNPR(totals.taxAmount)}</span>
            </div>
          )}
          <div className="flex items-baseline justify-between border-t border-gray-200 pt-1.5 text-sm font-bold text-gray-900">
            <span>{vatEnabled ? 'Total (Tax Invoice)' : 'Total (Estimate)'}</span>
            <span className="text-lg font-extrabold text-teal-800 tabular-nums">{formatNPR(totals.total)}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {PAYMENT_METHODS.map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() => onPaymentMethodChange(pm.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                paymentMethod === pm.id
                  ? 'bg-teal-700 text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>

        {paymentMethod === 'split' && (
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-gray-200 bg-gray-50 p-2">
            <input
              type="number"
              min="0"
              value={splitCash}
              onChange={(e) => onSplitCashChange(e.target.value)}
              placeholder="Cash"
              className="rounded border border-gray-300 bg-white px-2 text-xs"
            />
            <input
              type="number"
              min="0"
              value={splitDigital}
              onChange={(e) => onSplitDigitalChange(e.target.value)}
              placeholder="QR"
              className="rounded border border-gray-300 bg-white px-2 text-xs"
            />
            <div className={`flex items-center justify-end font-mono text-[11px] font-bold ${splitCheck.valid ? 'text-amber-700' : 'text-red-600'}`}>
              Due {splitRemaining.toFixed(0)}
            </div>
          </div>
        )}

        {needsQr && cart.length > 0 && qrAmount > 0 && (
          <button
            type="button"
            onClick={() => onOpenQr(qrAmount)}
            className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100"
          >
            <QrCode size={14} /> Show Dynamic QR ({formatNPR(qrAmount)})
          </button>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="outline"
            fullWidth
            disabled={cart.length === 0 || isSavingEstimate || isSubmitting}
            isLoading={isSavingEstimate}
            onClick={onSaveEstimate}
          >
            <FileText size={15} className="mr-1.5" />
            Save Estimate
          </Button>
          <Button
            fullWidth
            disabled={cart.length === 0 || isSubmitting || isSavingEstimate}
            isLoading={isSubmitting}
            onClick={onCheckout}
          >
            <ShieldCheck size={15} className="mr-1.5" />
            Complete Sale
          </Button>
        </div>

        {!vatEnabled && (
          <p className="text-center text-[10px] leading-snug text-gray-500">
            {disclaimer}
          </p>
        )}
      </div>
    </div>
  );
}
