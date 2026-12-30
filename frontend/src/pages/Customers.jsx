import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, MessageCircle, Plus, Search, Wallet } from 'lucide-react';
import { downloadCsvExport } from '@/utils/exportCsv';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { formatNPR, formatDateTime } from '@/utils/formatters';
import { useBranding } from '@/utils/branding';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';

export default function Customers() {
  const queryClient = useQueryClient();
  const brand = useBranding();
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [newCustomer, setNewCustomer] = useState({ name: '', phone: '', address: '' });
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState(null);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState('cash');

  const { data, isLoading } = useQuery({
    queryKey: ['customers', search],
    queryFn: () =>
      api.get(`/customers${search.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''}`).then((r) => r.data || []),
  });

  const { data: ledgerData } = useQuery({
    queryKey: ['customerLedger', selected?._id],
    queryFn: () => api.get(`/customers/${selected._id}/ledger`).then((r) => r.data),
    enabled: !!selected?._id,
  });

  const customers = Array.isArray(data) ? data : [];
  const totalReceivable = customers.reduce((sum, c) => sum + (c.udharoBalance || 0), 0);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post('/customers', newCustomer);
      toast.success('Customer added');
      setShowAdd(false);
      setNewCustomer({ name: '', phone: '', address: '' });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    } catch (err) {
      toast.error(err.message || 'Could not add customer');
    } finally {
      setSaving(false);
    }
  };

  const handleSettle = async (e) => {
    e.preventDefault();
    if (!selected) return;
    try {
      setSaving(true);
      await api.post(`/customers/${selected._id}/settle`, {
        amount: Number(settleAmount),
        paymentMethod: settleMethod,
      });
      toast.success('Udharo payment recorded');
      setSettleAmount('');
      queryClient.invalidateQueries({ queryKey: ['customers'] });
      queryClient.invalidateQueries({ queryKey: ['customerLedger', selected._id] });
    } catch (err) {
      toast.error(err.message || 'Could not record settlement');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Customers & Udharo (Khata)</h1>
          <p className="text-sm text-gray-500">
            Total receivable: <strong className="text-amber-700">{formatNPR(totalReceivable)}</strong>
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadCsvExport('customers')}>
            <Download size={14} className="mr-1.5" /> CSV
          </Button>
          <Button onClick={() => setShowAdd(true)}>
            <Plus size={16} className="mr-1.5" /> Add Customer
          </Button>
        </div>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
        <input
          type="text"
          placeholder="Search name or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-xs font-semibold uppercase text-gray-500">
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3 text-right">Udharo Due</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={4} className="py-10 text-center text-gray-500">Loading customers...</td></tr>
              ) : customers.length === 0 ? (
                <tr><td colSpan={4} className="py-10 text-center text-gray-500">No customers added yet.</td></tr>
              ) : (
                customers.map((c) => {
                  const rawDigits = String(c.phone || '').replace(/\D/g, '');
                  const waPhone = rawDigits.length === 10 && rawDigits.startsWith('9') ? `977${rawDigits}` : rawDigits;
                  const remindText = `Namaste ${c.name}, gentle reminder from ${brand.businessName || brand.appName}: your pending Udharo balance is ${formatNPR(c.udharoBalance)}. Thank you!`;
                  return (
                    <tr key={c._id} className={`border-b border-gray-50 ${c.udharoBalance > 0 ? 'bg-amber-50/30' : ''}`}>
                      <td className="px-4 py-3 font-semibold text-gray-900">{c.name}</td>
                      <td className="px-4 py-3 text-gray-600">{c.phone}</td>
                      <td className={`px-4 py-3 text-right font-mono font-bold ${c.udharoBalance > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {formatNPR(c.udharoBalance || 0)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {c.udharoBalance > 0 && waPhone && (
                            <a
                              href={`https://wa.me/${waPhone}?text=${encodeURIComponent(remindText)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800"
                            >
                              <MessageCircle size={13} /> Remind
                            </a>
                          )}
                          <Button size="sm" variant="outline" onClick={() => setSelected(c)}>
                            <Wallet size={13} className="mr-1" /> Ledger
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Add Customer" maxWidth="max-w-md">
        <form onSubmit={handleCreate} className="space-y-4">
          <Input label="Name" required value={newCustomer.name} onChange={(e) => setNewCustomer((v) => ({ ...v, name: e.target.value }))} />
          <Input label="Phone" required value={newCustomer.phone} onChange={(e) => setNewCustomer((v) => ({ ...v, phone: e.target.value }))} />
          <Input label="Address (optional)" value={newCustomer.address} onChange={(e) => setNewCustomer((v) => ({ ...v, address: e.target.value }))} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving}>Save Customer</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!selected} onClose={() => setSelected(null)} title={selected ? `${selected.name} — Udharo Ledger` : ''} maxWidth="max-w-lg">
        {selected && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-lg bg-amber-50 p-3 text-sm">
              <span className="text-amber-900">Current Due</span>
              <span className="font-mono text-lg font-bold text-amber-800">
                {formatNPR(ledgerData?.customer?.udharoBalance ?? selected.udharoBalance ?? 0)}
              </span>
            </div>

            {(ledgerData?.customer?.udharoBalance ?? selected.udharoBalance ?? 0) > 0 && (
              <form onSubmit={handleSettle} className="flex flex-wrap items-end gap-2 rounded-lg border border-gray-200 p-3">
                <div className="flex-1 min-w-[120px]">
                  <label className="mb-1 block text-xs font-semibold text-gray-600">Receive Amount (NPR)</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    value={settleAmount}
                    onChange={(e) => setSettleAmount(e.target.value)}
                    className="h-9 w-full rounded-lg border border-gray-300 px-2.5 text-sm"
                  />
                </div>
                <select
                  value={settleMethod}
                  onChange={(e) => setSettleMethod(e.target.value)}
                  className="h-9 rounded-lg border border-gray-300 bg-white px-2.5 text-sm"
                >
                  <option value="cash">Cash</option>
                  <option value="qr">Fonepay/QR</option>
                  <option value="esewa">eSewa</option>
                  <option value="khalti">Khalti</option>
                </select>
                <Button type="submit" size="sm" isLoading={saving}>Settle</Button>
              </form>
            )}

            <div className="max-h-60 space-y-2 overflow-y-auto">
              {(ledgerData?.entries || []).map((entry) => (
                <div key={entry._id} className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50 px-3 py-2 text-xs">
                  <div>
                    <div className="font-semibold text-gray-800 capitalize">{entry.entryType.replace('_', ' ')}</div>
                    <div className="text-gray-500">{formatDateTime(entry.createdAt)} • {entry.notes}</div>
                  </div>
                  <div className={`font-mono font-bold ${entry.amount >= 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {entry.amount >= 0 ? '+' : ''}{formatNPR(entry.amount)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
