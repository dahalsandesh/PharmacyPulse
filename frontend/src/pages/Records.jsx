import { TableView } from '@/components/ui/TableView';
import { t } from '@/utils/i18n';
import React, { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { LogIn } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';

const password = { key: 'password', label: 'Password (6+ characters)', type: 'password', required: true, minLength: 6 };
const person = [{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, password];

const CONFIG = {
  staff: { title: 'Team & Roles', one: 'team member', url: '/staff', roles: ['admin'], fields: person, columns: ['name', 'email', 'role'], reset: true },
  users: { title: 'Users', one: 'user', url: '/admin/users', roles: ['superadmin'], fields: person, columns: ['name', 'email', 'role', 'pharmacyId'], reset: true },
  suppliers: {
    title: 'Suppliers', one: 'supplier', url: '/suppliers', roles: ['admin', 'manager', 'staff'], edit: true,
    fields: [{ key: 'name', label: 'Name', required: true }, { key: 'contactPerson', label: 'Contact person' }, { key: 'phone', label: 'Phone' }, { key: 'address', label: 'Address' }],
    columns: ['name', 'contactPerson', 'phone', 'address'],
  },
};
const HEADINGS = { name: 'Name', email: 'Email', role: 'Role', pharmacyId: 'Pharmacy', contactPerson: 'Contact person', phone: 'Phone', address: 'Address' };

const Records = ({ type }) => {
  const { title, one, url, roles, fields, columns, reset, edit } = CONFIG[type];
  const navigate = useNavigate();
  const { user, startImpersonation } = useAuthStore();
  const allowed = roles.includes(user?.role);
  const queryClient = useQueryClient();
  const [form, setForm] = useState(null); // { mode, id, values }
  const [saving, setSaving] = useState(false);

  const handleLoginAsUser = async (row) => {
    const pharmacyId = row.pharmacyId?._id || row.pharmacyId;
    if (!pharmacyId) return toast.error('User has no pharmacy assigned');
    try {
      setSaving(true);
      const res = await api.post(`/admin/pharmacies/${pharmacyId}/impersonate`, { userId: row._id });
      startImpersonation(res.data.user, res.data.token);
      queryClient.clear();
      toast.success(`Support view: ${res.data.user.name}`);
      navigate('/', { replace: true });
    } catch (err) {
      toast.error(err.message || 'Could not impersonate user');
    } finally {
      setSaving(false);
    }
  };
  const list = useQuery({ queryKey: [type], queryFn: () => api.get(url), enabled: allowed });
  const pharmacies = useQuery({ queryKey: ['adminPharmacies'], queryFn: () => api.get('/admin/pharmacies'), enabled: type === 'users' && allowed });
  const attendanceCfg = useQuery({
    queryKey: ['attendanceConfig'],
    queryFn: () => api.get('/attendance/config').then((r) => r.data?.config),
    enabled: type === 'staff' && allowed,
  });
  const shifts = attendanceCfg.data?.shifts || [];

  if (!allowed) return <Navigate to="/" replace />;

  const send = async (request) => {
    try {
      setSaving(true);
      await request();
      await queryClient.invalidateQueries({ queryKey: [type] });
      setForm(null);
      toast.success('Saved');
    } catch (err) {
      toast.error(err.message || 'Could not save');
    } finally {
      setSaving(false);
    }
  };
  const submit = (e) => {
    e.preventDefault();
    send(() => (form.id ? api.put(`${url}/${form.id}`, form.values) : api.post(url, form.values)));
  };
  const set = (key, value) => setForm((f) => ({ ...f, values: { ...f.values, [key]: value } }));
  const shown = !form ? [] : form.mode === 'reset' ? [password] : fields;
  const rows = list.data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t(title)}</h1>
        <Button onClick={() => setForm({ mode: 'add', values: (type === 'users' || type === 'staff') ? { role: 'staff' } : {} })}>Add {one}</Button>
      </div>
      <div className="bg-white rounded-2xl card-shadow overflow-x-auto">
        <TableView>
<table className="w-full text-left text-sm">
          <thead>
            <tr>{columns.map((c) => <th key={c} className="px-4 py-3">{t(HEADINGS[c])}</th>)}<th className="px-4 py-3">{t('Status')}</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row._id} className={`border-t border-medstore-border ${row.isActive ? '' : 'bg-red-50/40'}`}>
                {columns.map((c) => (
                  <td key={c} className="px-4 py-3">
                    {c === 'pharmacyId' ? (row[c]?.name || '-') : c === 'role' ? (
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${
                        row.role === 'admin' ? 'bg-teal-50 text-teal-800'
                          : row.role === 'manager' ? 'bg-blue-50 text-blue-700'
                          : row.role === 'superadmin' ? 'bg-purple-50 text-purple-700'
                          : 'bg-gray-100 text-gray-700'
                      }`}>
                        {row.role === 'staff' ? 'Pharmacist / Staff' : row.role}
                      </span>
                    ) : (row[c] || '-')}
                  </td>
                ))}
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ${row.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${row.isActive ? 'bg-emerald-500' : 'bg-red-500'}`} />
                    {row.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right whitespace-nowrap">
                  {type === 'users' && row.role !== 'superadmin' && row.isActive && row.pharmacyId && (
                    <Button size="sm" variant="outline" disabled={saving} onClick={() => handleLoginAsUser(row)} className="mr-1">
                      <LogIn size={13} className="mr-1" /> Login as
                    </Button>
                  )}
                  {type === 'staff' && shifts.length > 0 && (
                    <select
                      value={row.assignedShiftId || ''}
                      onChange={(e) => send(() => api.put(`${url}/${row._id}`, { assignedShiftId: e.target.value }))}
                      className="mr-2 h-8 rounded-md border border-gray-200 bg-white px-2 text-xs text-gray-700"
                      title="Assigned shift"
                    >
                      <option value="">Flexible</option>
                      {shifts.map((sh) => (
                        <option key={sh.id} value={sh.id}>{sh.name} ({sh.start}–{sh.end})</option>
                      ))}
                    </select>
                  )}
                  {type === 'staff' && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={saving}
                      onClick={() => send(() => api.put(`${url}/${row._id}`, { role: row.role === 'manager' ? 'staff' : 'manager' }))}
                    >
                      {row.role === 'manager' ? 'Set Staff' : 'Make Manager'}
                    </Button>
                  )}
                  {edit && <Button size="sm" variant="ghost" onClick={() => setForm({ mode: 'edit', id: row._id, values: Object.fromEntries(fields.map((f) => [f.key, row[f.key] || ''])) })}>{t('Edit')}</Button>}
                  {reset && <Button size="sm" variant="ghost" onClick={() => setForm({ mode: 'reset', id: row._id, values: {} })}>Reset password</Button>}
                  {row._id !== user._id && (
                    <Button size="sm" variant="ghost" disabled={saving} onClick={() => send(() => api.put(`${url}/${row._id}`, { isActive: !row.isActive }))}>
                      {row.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
</TableView>
        {!rows.length && <p className="p-6 text-center text-sm">{list.isLoading ? 'Loading...' : list.isError ? 'Could not load this list. Refresh to try again.' : `No ${title.toLowerCase()} yet. Add the first ${one}.`}</p>}
      </div>
      <Modal isOpen={!!form} onClose={() => setForm(null)} title={form?.mode === 'reset' ? 'Reset password' : `${form?.mode === 'edit' ? 'Edit' : 'Add'} ${one}`} maxWidth="max-w-md">
        {form && (
          <form className="space-y-4" onSubmit={submit}>
            {shown.map(({ key, label, ...rest }) => <Input key={key} label={label} {...rest} value={form.values[key] || ''} onChange={(e) => set(key, e.target.value)} />)}
            {type === 'staff' && form.mode === 'add' && (
              <>
                <label className="block text-sm font-medium">Role
                  <select className="mt-1 h-10 w-full rounded-md border border-medstore-border bg-white px-3 text-sm" value={form.values.role || 'staff'} onChange={(e) => set('role', e.target.value)}>
                    <option value="staff">Pharmacist / Cashier (POS, sales, medicines, udharo)</option>
                    <option value="manager">Manager / In-Charge (Inventory, purchases, reports, services)</option>
                  </select>
                </label>
                {shifts.length > 0 && (
                  <label className="block text-sm font-medium">Shift (optional)
                    <select className="mt-1 h-10 w-full rounded-md border border-medstore-border bg-white px-3 text-sm" value={form.values.assignedShiftId || ''} onChange={(e) => set('assignedShiftId', e.target.value)}>
                      <option value="">Flexible / Open Hours</option>
                      {shifts.map((sh) => (
                        <option key={sh.id} value={sh.id}>{sh.name} ({sh.start}–{sh.end}{sh.overnight ? ' +1d' : ''})</option>
                      ))}
                    </select>
                  </label>
                )}
              </>
            )}
            {type === 'users' && form.mode === 'add' && (
              <>
                <label className="block text-sm font-medium">Role
                  <select className="mt-1 h-10 w-full rounded-md border border-medstore-border bg-white px-3 text-sm" value={form.values.role} onChange={(e) => set('role', e.target.value)}>
                    <option value="admin">Pharmacy Admin / Owner</option>
                    <option value="manager">Manager</option>
                    <option value="staff">Pharmacist / Cashier</option>
                  </select>
                </label>
                <label className="block text-sm font-medium">Pharmacy
                  <select required className="mt-1 h-10 w-full rounded-md border border-medstore-border bg-white px-3 text-sm" value={form.values.pharmacyId || ''} onChange={(e) => set('pharmacyId', e.target.value)}>
                    <option value="">Choose a pharmacy</option>
                    {(pharmacies.data?.data || []).map((p) => <option key={p._id} value={p._id}>{p.name}</option>)}
                  </select>
                </label>
              </>
            )}
            <Button type="submit" fullWidth isLoading={saving}>{t('Save')}</Button>
          </form>
        )}
      </Modal>
    </div>
  );
};

export default Records;
