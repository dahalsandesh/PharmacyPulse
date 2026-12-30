import React, { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Smartphone, Save, ExternalLink } from 'lucide-react';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export default function AdminAppUpdates() {
  const { user } = useAuthStore();
  const queryClient = useQueryClient();
  const allowed = user?.role === 'superadmin';

  const { data, isLoading } = useQuery({
    queryKey: ['adminAppConfig'],
    queryFn: () => api.get('/admin/app-config?platform=mobile_android').then((r) => r.data),
    enabled: allowed,
  });

  const [form, setForm] = useState({
    latestVersionName: '1.0.0',
    latestVersionCode: 1,
    minSupportedVersionCode: 1,
    forceUpdate: false,
    downloadUrl: '',
    releaseNotes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!data) return;
    setForm({
      latestVersionName: data.latestVersionName || '1.0.0',
      latestVersionCode: data.latestVersionCode ?? 1,
      minSupportedVersionCode: data.minSupportedVersionCode ?? 1,
      forceUpdate: Boolean(data.forceUpdate),
      downloadUrl: data.downloadUrl || '',
      releaseNotes: data.releaseNotes || '',
    });
  }, [data]);

  if (!allowed) return <Navigate to="/" replace />;

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.put('/admin/app-config', {
        platform: 'mobile_android',
        ...form,
        latestVersionCode: Number(form.latestVersionCode) || 1,
        minSupportedVersionCode: Number(form.minSupportedVersionCode) || 1,
      });
      await queryClient.invalidateQueries({ queryKey: ['adminAppConfig'] });
      toast.success('App update policy saved');
    } catch (err) {
      toast.error(err.message || 'Could not save app update policy');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5 pb-10">
      <div className="flex items-center justify-between">
        <h1 className="flex items-center font-display text-2xl font-bold text-gray-900">
          <Smartphone className="mr-2.5 text-teal-700" size={24} />
          Android App Updates
        </h1>
      </div>

      {isLoading ? (
        <div className="p-8 text-center text-sm text-gray-500">Loading app update policy...</div>
      ) : (
        <form onSubmit={handleSave} className="space-y-4 rounded-2xl border border-medstore-border bg-white p-6 card-shadow">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input
              label="Latest Version Name"
              placeholder="1.1.0"
              required
              value={form.latestVersionName}
              onChange={(e) => setForm((f) => ({ ...f, latestVersionName: e.target.value }))}
            />
            <Input
              label="Latest Version Code"
              type="number"
              min="1"
              required
              value={form.latestVersionCode}
              onChange={(e) => setForm((f) => ({ ...f, latestVersionCode: e.target.value }))}
            />
            <Input
              label="Min Supported Code"
              type="number"
              min="1"
              required
              value={form.minSupportedVersionCode}
              onChange={(e) => setForm((f) => ({ ...f, minSupportedVersionCode: e.target.value }))}
            />
          </div>

          <Input
            label="APK Download URL (HTTPS)"
            type="url"
            placeholder="https://github.com/dahalsandesh/PharmacyPulse/releases/download/mobile-latest/pharmacypulse-mobile-latest.apk"
            value={form.downloadUrl}
            onChange={(e) => setForm((f) => ({ ...f, downloadUrl: e.target.value }))}
          />
          {form.downloadUrl && (
            <a
              href={form.downloadUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:underline"
            >
              Test download link <ExternalLink size={12} />
            </a>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-gray-500">
              Release Notes
            </label>
            <textarea
              rows={3}
              maxLength={1000}
              placeholder="What changed in this release..."
              value={form.releaseNotes}
              onChange={(e) => setForm((f) => ({ ...f, releaseNotes: e.target.value }))}
              className="w-full rounded-lg border border-gray-300 bg-gray-50 p-3 text-sm outline-none focus:ring-2 focus:ring-medstore-teal"
            />
          </div>

          <label className="flex items-center justify-between gap-3 rounded-xl border border-gray-200 p-3.5 text-sm">
            <div>
              <div className="font-semibold text-gray-900">Force Update</div>
              <div className="text-xs text-gray-500">
                Blocks older app versions until the user downloads &amp; installs the update.
              </div>
            </div>
            <input
              type="checkbox"
              checked={form.forceUpdate}
              onChange={(e) => setForm((f) => ({ ...f, forceUpdate: e.target.checked }))}
              className="h-4 w-4 accent-red-600"
            />
          </label>

          <div className="pt-2">
            <Button type="submit" isLoading={saving}>
              <Save size={16} className="mr-1.5" /> Save Release Policy
            </Button>
          </div>
        </form>
      )}
    </div>
  );
}
