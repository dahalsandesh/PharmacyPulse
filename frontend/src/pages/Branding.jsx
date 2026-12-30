import { t } from '@/utils/i18n';
import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Cloud, QrCode, X } from 'lucide-react';
import api from '@/services/api';
import { uploadFileToR2, formatBytes } from '@/utils/uploadFile';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useBranding, DEFAULTS, DEFAULT_BILLING_SETTINGS, DEFAULT_UI_PREFERENCES } from '@/utils/branding';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const readImageFile = async (file, onDone, folder = 'logos') => {
  if (!file) return;
  try {
    const result = await uploadFileToR2(file, { folder, allowBase64Fallback: true });
    if (result?.url) onDone(result.url);
  } catch {
    // Error toast already shown by uploadFileToR2
  }
};

const Form = ({ initial }) => {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const { data: storageUsage } = useQuery({
    queryKey: ['uploadUsage'],
    queryFn: () => api.get('/uploads/usage').then((r) => r.data || null),
    staleTime: 60_000,
  });
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));
  const setBilling = (key, value) =>
    setForm((f) => ({
      ...f,
      billingSettings: { ...DEFAULT_BILLING_SETTINGS, ...(f.billingSettings || {}), [key]: value },
    }));
  const setUiPref = (key, value) =>
    setForm((f) => ({
      ...f,
      uiPreferences: { ...DEFAULT_UI_PREFERENCES, ...(f.uiPreferences || {}), [key]: value },
    }));

  const bs = { ...DEFAULT_BILLING_SETTINGS, ...(form.billingSettings || {}) };
  const ui = { ...DEFAULT_UI_PREFERENCES, ...(form.uiPreferences || {}) };
  const entitlements = form.features || {};
  const isWhiteLabel = Boolean(form.effectiveFeatures?.whiteLabel || entitlements.enableWhiteLabel);
  const displayBusinessName = form.businessName || form.pharmacyName || form.appName || '';

  const save = async (next) => {
    try {
      setSaving(true);
      await api.put('/branding', {
        ...next,
        // Save tenant business/bill name into branding.appName; keep optional receipt logo
        appName: next.businessName !== undefined ? next.businessName : next.appName,
        logo: next.receiptLogo !== undefined ? next.receiptLogo : (next.logo === DEFAULTS.logo ? '' : next.logo),
      });
      await queryClient.invalidateQueries({ queryKey: ['branding'] });
      setForm(next);
      toast.success('Settings saved');
    } catch (err) {
      toast.error(err.message || 'Could not save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5 rounded-2xl border border-medstore-border bg-white p-6 card-shadow">
        <div>
          <h2 className="font-display text-base font-bold text-gray-900">Business Profile (Shown on Bills)</h2>
          <p className="mt-0.5 text-xs text-gray-500">These details appear on your printed receipts, estimates, and WhatsApp bills.</p>
          {storageUsage?.configured && (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-teal-700">
              <Cloud size={12} /> Cloud storage active · {storageUsage.objectCount} {storageUsage.objectCount === 1 ? 'file' : 'files'} ({formatBytes(storageUsage.totalBytes)})
            </p>
          )}
        </div>
        <Input
          label="Pharmacy / Business Name on Bills"
          maxLength={40}
          placeholder="e.g. City Care Pharmacy"
          value={displayBusinessName}
          onChange={(e) => set('businessName', e.target.value)}
        />
        {[['address', 'Address on bills'], ['phone', 'Phone on bills'], ['pan', 'PAN / VAT number']].map(([key, label]) => (
          <Input key={key} label={label} value={form[key] || ''} onChange={(e) => set(key, e.target.value)} />
        ))}
        <div className="flex items-center justify-between gap-3">
          <label className="block flex-1 text-sm font-medium">
            Shop Logo for Receipts (optional, PNG/JPG/WebP &lt; 200 KB)
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => readImageFile(e.target.files[0], (v) => set('receiptLogo', v), 'logos')} className="mt-1 block w-full text-sm" />
          </label>
          {form.receiptLogo && (
            <div className="relative shrink-0">
              <img src={form.receiptLogo} alt="Receipt logo" className="h-12 w-12 rounded border border-gray-200 bg-white object-contain p-0.5" />
              <button type="button" onClick={() => set('receiptLogo', '')} className="absolute -right-1.5 -top-1.5 rounded-full bg-red-600 p-0.5 text-white">
                <X size={11} />
              </button>
            </div>
          )}
        </div>

        {isWhiteLabel ? (
          <>
            <hr className="border-gray-100" />
            <h2 className="font-display text-base font-bold text-gray-900">White-Label App Theme</h2>
            <p className="text-xs text-gray-500">Enabled on your plan — customize sidebar and accent colors across the app.</p>
            <div className="grid grid-cols-2 gap-4">
              {[['primary', 'Accent color'], ['sidebar', 'Sidebar color']].map(([key, label]) => (
                <label key={key} className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium">
                  {label}
                  <input type="color" value={form[key]} onChange={(e) => set(key, e.target.value)} className="h-8 w-12" />
                </label>
              ))}
            </div>
          </>
        ) : (
          <p className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs text-gray-500">
            App logo & colors stay branded as <strong>स्वास्थ्यSync</strong>. Custom white-label branding is available as an Enterprise add-on via support.
          </p>
        )}

        <hr className="border-gray-100" />
        <h2 className="font-display text-base font-bold text-gray-900">Bill Display & Nepal IRD Mode</h2>
        <p className="rounded-lg border border-amber-100 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-900">
          Non-VAT pharmacies should keep <strong>IRD VAT Registered</strong> OFF (Estimate slip only — no 13% VAT charged, with the disclaimer below). You can still show your PAN number on slips if PAN-registered.
        </p>

        <div className="space-y-2.5">
          {[
            ['vatEnabled', 'IRD VAT Registered (13% VAT)', 'Charges 13% VAT on taxable items only (essential medicines stay exempt).'],
            ['showPanOnBill', 'Show PAN / VAT number on bill', 'Print your PAN number under the pharmacy name on receipts.'],
            ['showQrOnBill', 'Show Payment QR on bill', 'Include the matching eSewa, Khalti, or Fonepay QR on receipts for digital payments.'],
            ['useBsDates', 'Print Dual BS + AD Dates', 'Show Bikram Sambat date above AD on thermal slips.'],
          ].map(([key, title, desc]) => (
            <label key={key} className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 text-sm">
              <div>
                <div className="font-semibold text-gray-900">{title}</div>
                <div className="text-xs text-gray-500">{desc}</div>
              </div>
              <input
                type="checkbox"
                checked={key === 'useBsDates' || key === 'showQrOnBill' ? bs[key] !== false : Boolean(bs[key])}
                onChange={(e) => setBilling(key, e.target.checked)}
                className="h-4 w-4 shrink-0 accent-teal-700"
              />
            </label>
          ))}
        </div>

        <Input
          label="Estimate Disclaimer (small text below bill)"
          maxLength={220}
          value={bs.estimateDisclaimer}
          onChange={(e) => setBilling('estimateDisclaimer', e.target.value)}
        />
        <Input
          label="Receipt Footer Message"
          maxLength={200}
          value={bs.receiptFooter}
          onChange={(e) => setBilling('receiptFooter', e.target.value)}
        />

        <hr className="border-gray-100" />
        <div>
          <h2 className="font-display text-base font-bold text-gray-900">Expiry Alert Rules</h2>
          <p className="mt-0.5 text-xs text-gray-500">Choose how many days before expiry batches trigger warnings or write-off prompts.</p>
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Urgent Warning / Write-Off (days)"
            type="number"
            min="7"
            max="180"
            value={bs.expiryWarningDays ?? 30}
            onChange={(e) => setBilling('expiryWarningDays', Number(e.target.value) || 30)}
          />
          <Input
            label="Watch List Window (days)"
            type="number"
            min="15"
            max="365"
            value={bs.expiryLookaheadDays ?? 90}
            onChange={(e) => setBilling('expiryLookaheadDays', Number(e.target.value) || 90)}
          />
        </div>

        <hr className="border-gray-100" />
        <h2 className="font-display text-base font-bold text-gray-900">Payment Wallets & QR</h2>

        {/* eSewa */}
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3.5">
          <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">eSewa</div>
          <Input
            label="eSewa ID / Mobile Number"
            placeholder="98XXXXXXXX"
            value={bs.esewaId || ''}
            onChange={(e) => setBilling('esewaId', e.target.value)}
          />
          <div className="flex items-center justify-between gap-3">
            <label className="block flex-1 text-xs font-medium text-gray-700">
              eSewa QR Image (optional, &lt; 200 KB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => readImageFile(e.target.files[0], (v) => setBilling('esewaQrImage', v), 'qr')}
                className="mt-1 block w-full text-xs"
              />
            </label>
            {bs.esewaQrImage && (
              <div className="relative shrink-0">
                <img src={bs.esewaQrImage} alt="eSewa QR" className="h-14 w-14 rounded border border-emerald-200 bg-white object-contain p-0.5" />
                <button type="button" onClick={() => setBilling('esewaQrImage', '')} className="absolute -right-1.5 -top-1.5 rounded-full bg-red-600 p-0.5 text-white">
                  <X size={11} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Khalti */}
        <div className="space-y-3 rounded-xl border border-purple-200 bg-purple-50/40 p-3.5">
          <div className="text-xs font-bold uppercase tracking-wider text-purple-800">Khalti</div>
          <Input
            label="Khalti ID / Mobile Number"
            placeholder="98XXXXXXXX"
            value={bs.khaltiId || ''}
            onChange={(e) => setBilling('khaltiId', e.target.value)}
          />
          <div className="flex items-center justify-between gap-3">
            <label className="block flex-1 text-xs font-medium text-gray-700">
              Khalti QR Image (optional, &lt; 200 KB)
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => readImageFile(e.target.files[0], (v) => setBilling('khaltiQrImage', v), 'qr')}
                className="mt-1 block w-full text-xs"
              />
            </label>
            {bs.khaltiQrImage && (
              <div className="relative shrink-0">
                <img src={bs.khaltiQrImage} alt="Khalti QR" className="h-14 w-14 rounded border border-purple-200 bg-white object-contain p-0.5" />
                <button type="button" onClick={() => setBilling('khaltiQrImage', '')} className="absolute -right-1.5 -top-1.5 rounded-full bg-red-600 p-0.5 text-white">
                  <X size={11} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Fonepay / Bank QR */}
        <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50/60 p-3.5">
          <div className="text-xs font-bold uppercase tracking-wider text-gray-700">Fonepay / Bank NepalQR</div>
          <Input
            label="Provider Label"
            value={bs.qrProviderLabel}
            onChange={(e) => setBilling('qrProviderLabel', e.target.value)}
          />
          <Input
            label="Bank Account / Merchant Name"
            value={bs.bankAccountName}
            onChange={(e) => setBilling('bankAccountName', e.target.value)}
          />
          <Input
            label="Account Number / Merchant ID"
            value={bs.bankAccountNumber}
            onChange={(e) => setBilling('bankAccountNumber', e.target.value)}
          />
          <Input
            label="Static EMVCo QR Payload (optional, starts with 000201...)"
            value={bs.qrMerchantCode}
            onChange={(e) => setBilling('qrMerchantCode', e.target.value)}
          />
        </div>

        <hr className="border-gray-100" />
        <h2 className="font-display text-base font-bold text-gray-900">Simple Mode — Visible Counter Modules</h2>
        <div className="space-y-2">
          {[
            ['showLooseDispensing', 'enableLooseDispensing', 'Loose / Cut Tablet Buttons (+1 tab / +Strip)'],
            ['showEstimates', 'enableEstimates', 'Estimate Billing (Save EST slips)'],
            ['showUdharo', 'enableUdharo', 'Customers & Udharo (Khata)'],
            ['showServices', 'enableServices', 'Clinic Services Tab (Dressing, Injection, Doctor Fee)'],
          ].map(([prefKey, entKey, label]) => {
            const granted = entitlements[entKey] !== false;
            return (
              <label key={prefKey} className={`flex items-center justify-between gap-3 rounded-lg border p-2.5 text-sm ${granted ? 'border-gray-200' : 'border-gray-100 bg-gray-50 opacity-60'}`}>
                <div>
                  <span className="font-medium text-gray-800">{label}</span>
                  {!granted && <span className="ml-2 text-[10px] font-semibold text-amber-700">(Ask SuperAdmin to enable)</span>}
                </div>
                <input
                  type="checkbox"
                  disabled={!granted}
                  checked={granted && Boolean(ui[prefKey])}
                  onChange={(e) => setUiPref(prefKey, e.target.checked)}
                  className="h-4 w-4 accent-teal-700"
                />
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Button isLoading={saving} onClick={() => save(form)}>{t('Save settings')}</Button>
          {isWhiteLabel && <Button variant="secondary" disabled={saving} onClick={() => save({ ...form, primary: DEFAULTS.primary, sidebar: DEFAULTS.sidebar })}>Reset theme</Button>}
        </div>
      </div>

      {/* Live Preview */}
      <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-5 font-mono text-xs text-gray-800 card-shadow">
          {form.receiptLogo && (
            <div className="mb-1.5 flex justify-center">
              <img src={form.receiptLogo} alt="" className="h-10 w-10 object-contain" />
            </div>
          )}
          <div className="text-center font-bold uppercase">{displayBusinessName || 'Pharmacy Name'}</div>
          {form.address && <div className="text-center text-[10px] text-gray-500">{form.address}</div>}
          {form.phone && <div className="text-center text-[10px] text-gray-500">Tel: {form.phone}</div>}
          {bs.showPanOnBill && form.pan && (
            <div className="text-center text-[10px] text-gray-600">
              {bs.vatEnabled ? 'PAN/VAT' : 'PAN'}: {form.pan}
            </div>
          )}
          <div className="mt-1 text-center text-[10px] font-semibold text-gray-600">
            {bs.vatEnabled ? 'TAX INVOICE #INV-0001' : 'BILL #INV-0001'}
          </div>
          <div className="my-3 border-t border-dashed border-gray-300" />
          <div className="flex justify-between"><span>Paracetamol 500mg x10</span><span>20.00</span></div>
          <div className="my-3 border-t border-dashed border-gray-300" />
          <div className="flex justify-between font-bold"><span>TOTAL</span><span>NPR 20.00</span></div>
          {bs.showQrOnBill !== false && (
            <div className="mt-3 flex flex-col items-center gap-1 text-[9px] text-gray-500">
              <div className="flex h-12 w-12 items-center justify-center rounded border border-dashed border-gray-300 bg-gray-50">
                <QrCode size={22} className="text-gray-400" />
              </div>
              <span>QR shown on digital bills</span>
            </div>
          )}
          <div className="mt-3 text-center text-[10px] text-gray-600">{bs.receiptFooter}</div>
          {!bs.vatEnabled && (
            <p className="mt-2 text-center text-[9px] leading-snug text-gray-500">
              {bs.estimateDisclaimer}
            </p>
          )}
          {!isWhiteLabel && (
            <div className="mt-1.5 text-center text-[9px] font-semibold text-gray-400">Powered by स्वास्थ्यSync</div>
          )}
        </div>
      </div>
    </div>
  );
};

const Branding = () => {
  const { user } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);
  const brand = useBranding();
  if (user?.role !== 'admin' || viewAsRole !== 'admin') return <Navigate to={viewAsRole === 'staff' ? '/sales' : '/'} replace />;
  return (
    <div className="space-y-6 pb-10">
      <h1 className="font-display text-2xl font-bold">Settings & Billing</h1>
      <Form key={JSON.stringify(brand)} initial={brand} />
    </div>
  );
};

export default Branding;
