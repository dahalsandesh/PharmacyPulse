import { t } from '@/utils/i18n';
import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useBranding, DEFAULTS, DEFAULT_BILLING_SETTINGS, DEFAULT_UI_PREFERENCES } from '@/utils/branding';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const Form = ({ initial }) => {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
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

  const pickLogo = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 200 * 1024) return toast.error('Choose an image under 200 KB');
    const reader = new FileReader();
    reader.onload = () => set('logo', reader.result);
    reader.readAsDataURL(file);
  };

  const save = async (next) => {
    try {
      setSaving(true);
      await api.put('/branding', { ...next, logo: next.logo === DEFAULTS.logo ? '' : next.logo });
      await queryClient.invalidateQueries({ queryKey: ['branding'] });
      setForm(next);
      toast.success('Branding & billing settings saved');
    } catch (err) {
      toast.error(err.message || 'Could not save branding');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5 rounded-2xl bg-white p-6 card-shadow">
        <h2 className="text-base font-bold text-gray-900">Pharmacy Identity & Theme</h2>
        <Input label="App name" maxLength={40} value={form.appName} onChange={(e) => set('appName', e.target.value)} />
        {[['address', 'Address on bills'], ['phone', 'Phone on bills'], ['pan', 'PAN / VAT number']].map(([key, label]) => (
          <Input key={key} label={label} value={form[key] || ''} onChange={(e) => set(key, e.target.value)} />
        ))}
        <label className="block text-sm font-medium">
          Logo (PNG, JPG or WebP, under 200 KB)
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickLogo} className="mt-1 block w-full text-sm" />
        </label>
        <div className="grid grid-cols-2 gap-4">
          {[['primary', 'Accent color'], ['sidebar', 'Sidebar color']].map(([key, label]) => (
            <label key={key} className="flex items-center justify-between rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium">
              {label}
              <input type="color" value={form[key]} onChange={(e) => set(key, e.target.value)} className="h-8 w-12" />
            </label>
          ))}
        </div>

        <hr className="border-gray-100" />
        <h2 className="text-base font-bold text-gray-900">Estimate Billing & IRD Mode</h2>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 text-sm">
          <div>
            <div className="font-semibold text-gray-900">IRD VAT Registered (13% VAT)</div>
            <div className="text-xs text-gray-500">Keep OFF for non-IRD estimate slips with disclaimer note.</div>
          </div>
          <input
            type="checkbox"
            checked={Boolean(bs.vatEnabled)}
            onChange={(e) => setBilling('vatEnabled', e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 p-3 text-sm">
          <div>
            <div className="font-semibold text-gray-900">Print Dual BS + AD Dates</div>
            <div className="text-xs text-gray-500">Show Bikram Sambat date above AD on thermal receipts.</div>
          </div>
          <input
            type="checkbox"
            checked={bs.useBsDates !== false}
            onChange={(e) => setBilling('useBsDates', e.target.checked)}
            className="h-4 w-4 accent-teal-700"
          />
        </label>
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
        <h2 className="text-base font-bold text-gray-900">Dynamic Payment QR (Fonepay / NepalQR)</h2>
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
          label="Account Number / Wallet ID"
          value={bs.bankAccountNumber}
          onChange={(e) => setBilling('bankAccountNumber', e.target.value)}
        />
        <Input
          label="Static EMVCo QR Payload (optional, starts with 000201...)"
          value={bs.qrMerchantCode}
          onChange={(e) => setBilling('qrMerchantCode', e.target.value)}
        />

        <hr className="border-gray-100" />
        <h2 className="text-base font-bold text-gray-900">Simple Mode — Visible Counter Modules</h2>
        <p className="text-xs text-gray-500">Hide tools your counter doesn&apos;t use to keep billing simple.</p>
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
          <Button isLoading={saving} onClick={() => save(form)}>{t('Save branding')}</Button>
          <Button variant="secondary" disabled={saving} onClick={() => save(DEFAULTS)}>Restore default</Button>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex min-h-[200px] overflow-hidden rounded-2xl bg-white card-shadow" aria-label="Preview">
          <div className="w-2/5 p-4 text-white" style={{ background: form.sidebar }}>
            <img src={form.logo} alt="" className="mb-2 h-10 w-10 object-contain" />
            <p className="break-words font-semibold">{form.appName}</p>
          </div>
          <div className="flex flex-1 items-end justify-end p-4">
            <span className="rounded-xl px-4 py-2 text-sm text-white" style={{ background: form.primary }}>New sale</span>
          </div>
        </div>

        <div className="rounded-2xl border border-dashed border-gray-300 bg-white p-5 font-mono text-xs text-gray-800 card-shadow">
          <div className="text-center font-bold uppercase">{form.appName}</div>
          <div className="text-center text-[10px] text-gray-500">
            {bs.vatEnabled ? 'TAX INVOICE #INV-0001' : 'ESTIMATE SLIP #EST-0001'}
          </div>
          <div className="my-3 border-t border-dashed border-gray-300" />
          <div className="flex justify-between"><span>Paracetamol 500mg x10</span><span>20.00</span></div>
          <div className="my-3 border-t border-dashed border-gray-300" />
          <div className="flex justify-between font-bold"><span>TOTAL</span><span>NPR 20.00</span></div>
          <div className="mt-3 text-center text-[10px] text-gray-600">{bs.receiptFooter}</div>
          {!bs.vatEnabled && (
            <p className="mt-2 text-center text-[9px] leading-snug text-gray-500">
              {bs.estimateDisclaimer}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

const Branding = () => {
  const { user } = useAuthStore();
  const brand = useBranding();
  if (user?.role !== 'admin') return <Navigate to="/" replace />;
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('Branding')} & Billing Settings</h1>
      <Form key={JSON.stringify(brand)} initial={brand} />
    </div>
  );
};

export default Branding;
