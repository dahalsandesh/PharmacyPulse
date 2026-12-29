import { t } from '@/utils/i18n';
import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useBranding, DEFAULTS } from '@/utils/branding';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

const Form = ({ initial }) => {
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const queryClient = useQueryClient();
  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }));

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
      toast.success('Branding saved');
    } catch (err) {
      toast.error(err.message || 'Could not save branding');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="bg-white p-6 rounded-2xl card-shadow space-y-5">
        <Input label="App name" maxLength={40} value={form.appName} onChange={(e) => set('appName', e.target.value)} />
        {[['address', 'Address on bills'], ['phone', 'Phone on bills'], ['pan', 'PAN/VAT number']].map(([key, label]) => (
          <Input key={key} label={label} value={form[key] || ''} onChange={(e) => set(key, e.target.value)} />
        ))}
        <label className="block text-sm font-medium">
          Logo (PNG, JPG or WebP, under 200 KB)
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pickLogo} className="mt-1 block w-full text-sm" />
        </label>
        {[['primary', 'Button and accent color'], ['sidebar', 'Sidebar color']].map(([key, label]) => (
          <label key={key} className="flex items-center justify-between text-sm font-medium">
            {label}
            <input type="color" value={form[key]} onChange={(e) => set(key, e.target.value)} className="h-10 w-16" />
          </label>
        ))}
        <div className="flex flex-wrap gap-3">
          <Button isLoading={saving} onClick={() => save(form)}>{t('Save branding')}</Button>
          <Button variant="secondary" disabled={saving} onClick={() => save(DEFAULTS)}>Restore default</Button>
        </div>
      </div>
      <div className="rounded-2xl overflow-hidden card-shadow bg-white flex min-h-[220px]" aria-label="Preview">
        <div className="w-2/5 p-4 text-white" style={{ background: form.sidebar }}>
          <img src={form.logo} alt="" className="w-10 h-10 object-contain mb-2" />
          <p className="font-semibold break-words">{form.appName}</p>
        </div>
        <div className="flex-1 p-4 flex items-end justify-end">
          <span className="rounded-xl px-4 py-2 text-sm text-white" style={{ background: form.primary }}>New sale</span>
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
      <h1 className="text-2xl font-bold">{t('Branding')}</h1>
      <Form key={JSON.stringify(brand)} initial={brand} />
    </div>
  );
};

export default Branding;
