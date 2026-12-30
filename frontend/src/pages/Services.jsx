import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Stethoscope, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { formatNPR } from '@/utils/formatters';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';

const CATEGORIES = ['dressing', 'injection', 'consultation', 'lab', 'procedure', 'delivery', 'other'];

export default function Services() {
  const { user } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);
  const effectiveRole = user?.role === 'admin' ? viewAsRole : user?.role === 'manager' ? (viewAsRole === 'staff' ? 'staff' : 'manager') : 'staff';
  const queryClient = useQueryClient();
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: '', category: 'dressing', price: '', taxExempt: true });

  const { data, isLoading } = useQuery({
    queryKey: ['services'],
    queryFn: () => api.get('/services').then((r) => r.data || []),
  });

  if (!['admin', 'manager'].includes(effectiveRole)) return <Navigate to="/sales" replace />;

  const services = Array.isArray(data) ? data : [];

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post('/services', { ...form, price: Number(form.price) });
      toast.success('Service added');
      setShowAdd(false);
      setForm({ name: '', category: 'dressing', price: '', taxExempt: true });
      queryClient.invalidateQueries({ queryKey: ['services'] });
    } catch (err) {
      toast.error(err.message || 'Could not add service');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/services/${id}`);
      toast.success('Service removed');
      queryClient.invalidateQueries({ queryKey: ['services'] });
    } catch (err) {
      toast.error(err.message || 'Could not remove service');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center text-2xl font-bold text-gray-900">
            <Stethoscope className="mr-2.5 text-medstore-teal" />
            Clinic & Pharmacy Services
          </h1>
          <p className="text-sm text-gray-500">
            Non-inventory charges like dressing, injection, BP check, nebulizer, or doctor consultation fees.
          </p>
        </div>
        <Button onClick={() => setShowAdd(true)}>
          <Plus size={16} className="mr-1.5" /> Add Service
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs font-semibold uppercase text-gray-500">
              <th className="px-4 py-3">Service</th>
              <th className="px-4 py-3">Category</th>
              <th className="px-4 py-3 text-right">Fee</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {isLoading ? (
              <tr><td colSpan={4} className="py-10 text-center text-gray-400">Loading...</td></tr>
            ) : services.length === 0 ? (
              <tr><td colSpan={4} className="py-10 text-center text-gray-400">No services yet. Add Dressing, Injection, BP Check, or Doctor Fee.</td></tr>
            ) : (
              services.map((s) => (
                <tr key={s._id} className="border-b border-gray-50">
                  <td className="px-4 py-3 font-semibold text-gray-900">{s.name}</td>
                  <td className="px-4 py-3 capitalize text-gray-600">{s.category}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-teal-800">{formatNPR(s.price)}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => handleDelete(s._id)} className="text-red-500 hover:text-red-700 p-1">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Add Service Charge" maxWidth="max-w-md">
        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Service Name *" required placeholder="e.g. Dressing Charge" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
          <label className="block text-sm font-medium">
            Category
            <select value={form.category} onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm">
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <Input label="Fee (NPR) *" type="number" min="0" step="0.01" required value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.taxExempt} onChange={(e) => setForm((f) => ({ ...f, taxExempt: e.target.checked }))} className="h-4 w-4 accent-teal-700" />
            VAT-exempt healthcare service
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save Service</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
