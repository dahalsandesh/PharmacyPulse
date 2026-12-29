import React from 'react';
import { FileText, Minus, Plus, QrCode, ShieldCheck, ShoppingCart, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { formatNPR } from '@/utils/formatters';
import { calculateCartTotals, DEFAULT_ESTIMATE_DISCLAIMER, validateSplitTender } from '@/utils/billing';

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
  const ef = brand?.effectiveFeatures || {};
  const showEstimates = ef.estimates !== false;
  const showUdharo = ef.udharo !== false;
  const showQr = ef.qrPayment !== false;
  const showLoose = ef.looseDispensing !== false;

  const paymentMethods = [
    { id: 'cash', label: 'Cash' },
    ...(showQr ? [{ id: 'qr', label: 'Fonepay/QR' }] : []),
    { id: 'esewa', label: 'eSewa' },
    { id: 'khalti', label: 'Khalti' },
    { id: 'card', label: 'Card' },
    ...(showUdharo ? [{ id: 'credit', label: 'Udharo' }] : []),
    { id: 'split', label: 'Split' },
  ];

  const totals = calculateCartTotals(cart, { discount: Number(discountVal) || 0, vatEnabled });
  const parsedSplitCash = Number(splitCash) || 0;
  const parsedSplitDigital = Number(splitDigital) || 0;
  const splitRemaining = Math.max(0, Number((totals.total - parsedSplitCash - parsedSplitDigital).toFixed(2)));
  const splitCheck = validateSplitTender(totals.total, {
    cashAmount: parsedSplitCash,
    digitalAmount: parsedSplitDigital,
    creditAmount: splitRemaining,
  });

  const [cashTendered, setCashTendered] = React.useState('');
  const needsQr =
    showQr &&
    (['qr', 'esewa', 'khalti'].includes(paymentMethod) ||
      (paymentMethod === 'split' && parsedSplitDigital > 0));
  const qrAmount = ['qr', 'esewa', 'khalti'].includes(paymentMethod) ? totals.total : parsedSplitDigital;
  const qrButtonLabel =
    paymentMethod === 'esewa'
      ? 'Show eSewa QR / ID'
      : paymentMethod === 'khalti'
        ? 'Show Khalti QR / ID'
        : 'Show Dynamic QR';
  const cashReceivedNum = Number(cashTendered) || 0;
  const changeDue = cashReceivedNum > 0 ? Number((cashReceivedNum - totals.total).toFixed(2)) : 0;
  const disclaimer = brand?.billingSettings?.estimateDisclaimer || DEFAULT_ESTIMATE_DISCLAIMER;

  const getKey = (item) => item.itemKey || (item.itemType === 'service' ? `svc:${item.serviceId}` : `med:${item.medicineId}`);
  const isStripUnit = (unit = '') => ['strip', 'box', 'pack', 'blister', 'sheet'].includes(String(unit).toLowerCase());

  return (
    <div className="flex w-full shrink-0 flex-col rounded-xl border border-medstore-border bg-white card-shadow lg:w-[410px]">
      <div className="flex items-center justify-between border-b border-gray-100 px-4 py-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-gray-900">
          <ShoppingCart size={18} className="text-teal-700" />
          Active Bill ({cart.length})
        </h2>
        {cart.length > 0 && (
          <button type="button" onClick={onClearCart} className="flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700">
            <Trash2 size={13} /> Clear
          </button>
        )}
      </div>

      <div className="max-h-60 flex-1 space-y-2 overflow-y-auto px-3.5 py-2.5">
        {cart.length === 0 ? (
          <p className="py-8 text-center text-xs text-gray-400">
            Scan a barcode or tap a medicine/service card to start billing.
          </p>
        ) : (
          cart.map((item) => {
            const key = getKey(item);
            const isService = item.itemType === 'service';
            const packSize = Number(item.packSize || 1);
            const looseStep = showLoose && !isService && packSize > 1 ? Number((1 / packSize).toFixed(3)) : null;
            const unitIsStrip = isStripUnit(item.unit);

            return (
              <div key={key} className={`rounded-lg border p-2.5 text-xs ${isService ? 'border-indigo-100 bg-indigo-50/40' : 'border-gray-100 bg-gray-50'}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold text-gray-900">{item.medicineName}</div>
                    <div className="text-[11px] text-gray-500">
                      {formatNPR(item.unitPrice)} / {isService ? 'service' : (item.unit || 'unit')}
                      {!isService && ` • ${item.availableStock} avail`}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onUpdateQty(key, Math.max(looseStep && unitIsStrip ? looseStep : 0.5, Number((item.quantity - 1).toFixed(3))))}
                      className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                    >
                      <Minus size={12} />
                    </button>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      max={isService ? undefined : item.availableStock}
                      value={item.quantity}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        if (Number.isFinite(val) && val > 0) onUpdateQty(key, val);
                      }}
                      className="h-6 w-12 rounded border border-gray-300 bg-white text-center text-xs font-semibold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = Number((item.quantity + 1).toFixed(3));
                        onUpdateQty(key, isService ? next : Math.min(item.availableStock, next));
                      }}
                      className="flex h-6 w-6 items-center justify-center rounded border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
                    >
                      <Plus size={12} />
                    </button>
                    <button type="button" onClick={() => onRemoveItem(key)} className="ml-1 text-gray-400 hover:text-red-500">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                {/* Nepal loose/cut tablet dispensing helper */}
                {looseStep && (
                  <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-gray-200/70 pt-1.5">
                    <span className="text-[10px] text-gray-500">
                      {unitIsStrip
                        ? `${Math.round(item.quantity * packSize)} tab(s) • ${formatNPR(item.unitPrice / packSize)}/tab`
                        : `Pack of ${packSize}`}
                    </span>
                    <div className="flex gap-1">
                      {unitIsStrip ? (
                        <button
                          type="button"
                          onClick={() => onUpdateQty(key, Math.min(item.availableStock, Number((item.quantity + looseStep).toFixed(3))))}
                          className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          +1 tab
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUpdateQty(key, Math.min(item.availableStock, Number((item.quantity + packSize).toFixed(3))))}
                          className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[10px] font-semibold text-teal-800 hover:bg-teal-100"
                        >
                          +Strip ({packSize})
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="space-y-3 border-t border-gray-100 p-3.5 text-xs">
        <div className={`grid gap-2 ${showUdharo ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {showUdharo && (
            <div>
              <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold text-gray-600">
                <Users size={11} /> Customer
              </label>
              <select value={customerId} onChange={(e) => onCustomerChange(e.target.value)} className="h-8 w-full rounded-lg border border-gray-200 bg-white px-2 text-xs">
                <option value="">Walk-in</option>
                {customers.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.udharoBalance > 0 ? `(Due ${c.udharoBalance})` : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-gray-600">Sold By</label>
            <select value={soldById} onChange={(e) => onSoldByChange(e.target.value)} className="h-8 w-full rounded-lg border border-gray-200 bg-white px-2 text-xs">
              {staffMembers.map((s) => (
                <option key={s._id} value={s._id}>{s.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-gray-600">Discount (NPR)</span>
          <input type="number" min="0" placeholder="0" value={discountVal} onChange={(e) => onDiscountChange(e.target.value)} className="h-8 w-24 rounded-lg border border-gray-200 px-2 text-right font-mono text-red-600" />
        </div>

        <div className="space-y-1 rounded-lg bg-gray-50 p-2.5">
          <div className="flex justify-between text-gray-600"><span>Subtotal</span><span className="font-mono">{formatNPR(totals.subtotal)}</span></div>
          {totals.discount > 0 && <div className="flex justify-between text-red-600"><span>Discount</span><span className="font-mono">-{formatNPR(totals.discount)}</span></div>}
          {vatEnabled && totals.taxAmount > 0 && <div className="flex justify-between text-emerald-700"><span>VAT (13%)</span><span className="font-mono">{formatNPR(totals.taxAmount)}</span></div>}
          <div className="flex items-baseline justify-between border-t border-gray-200 pt-1.5 text-sm font-bold text-gray-900">
            <span>{vatEnabled ? 'Total (Tax Invoice)' : 'Total (Estimate)'}</span>
            <span className="text-lg font-extrabold text-teal-800 tabular-nums">{formatNPR(totals.total)}</span>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {paymentMethods.map((pm) => (
            <button
              key={pm.id}
              type="button"
              onClick={() => onPaymentMethodChange(pm.id)}
              className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                paymentMethod === pm.id ? 'bg-teal-700 text-white' : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {pm.label}
            </button>
          ))}
        </div>

        {paymentMethod === 'cash' && cart.length > 0 && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-100 bg-emerald-50/50 px-2.5 py-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-emerald-900">Cash given</span>
              <input
                type="number"
                min="0"
                placeholder={totals.total.toFixed(0)}
                value={cashTendered}
                onChange={(e) => setCashTendered(e.target.value)}
                className="h-7 w-20 rounded border border-emerald-200 bg-white px-2 text-right font-mono text-xs"
              />
            </div>
            <span className={`font-mono text-[11px] font-bold tabular-nums ${changeDue < 0 ? 'text-red-600' : 'text-emerald-800'}`}>
              {cashReceivedNum <= 0 ? '—' : changeDue >= 0 ? `Return ${formatNPR(changeDue)}` : `Short ${formatNPR(Math.abs(changeDue))}`}
            </span>
          </div>
        )}

        {paymentMethod === 'split' && (
          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-gray-200 bg-gray-50 p-2">
            <input type="number" min="0" value={splitCash} onChange={(e) => onSplitCashChange(e.target.value)} placeholder="Cash" className="h-8 rounded border border-gray-300 bg-white px-2 text-xs" />
            <input type="number" min="0" value={splitDigital} onChange={(e) => onSplitDigitalChange(e.target.value)} placeholder="QR" className="h-8 rounded border border-gray-300 bg-white px-2 text-xs" />
            <div className={`flex items-center justify-end font-mono text-[11px] font-bold ${splitCheck.valid ? 'text-amber-700' : 'text-red-600'}`}>Due {splitRemaining.toFixed(0)}</div>
          </div>
        )}

        {needsQr && cart.length > 0 && qrAmount > 0 && (
          <button type="button" onClick={() => onOpenQr(qrAmount)} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100">
            <QrCode size={14} /> {qrButtonLabel} ({formatNPR(qrAmount)})
          </button>
        )}

        <div className={`grid gap-2 ${showEstimates ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {showEstimates && (
            <Button variant="outline" fullWidth disabled={cart.length === 0 || isSavingEstimate || isSubmitting} isLoading={isSavingEstimate} onClick={onSaveEstimate}>
              <FileText size={15} className="mr-1.5" /> Save Estimate
            </Button>
          )}
          <Button fullWidth disabled={cart.length === 0 || isSubmitting || isSavingEstimate} isLoading={isSubmitting} onClick={onCheckout}>
            <ShieldCheck size={15} className="mr-1.5" /> Complete Sale
          </Button>
        </div>

        {!vatEnabled && <p className="text-center text-[10px] leading-snug text-gray-500">{disclaimer}</p>}
      </div>
    </div>
  );
}
