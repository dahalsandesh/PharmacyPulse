import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calculator, CheckCircle2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import dayjs from 'dayjs';
import api from '@/services/api';
import { formatNPR, formatDate, formatDateTime } from '@/utils/formatters';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';

export default function ShiftClose() {
  const { user } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);
  const dateSystem = useSettingsStore((s) => s.dateSystem); // re-render immediately on AD/BS toggle
  const queryClient = useQueryClient();

  const effectiveRole =
    user?.role === 'admin'
      ? (['admin', 'manager', 'staff'].includes(viewAsRole) ? viewAsRole : 'admin')
      : user?.role === 'manager'
        ? (viewAsRole === 'staff' ? 'staff' : 'manager')
        : 'staff';
  const canViewHistory = effectiveRole === 'admin' || effectiveRole === 'manager';

  const [dateKey, setDateKey] = useState(dayjs().format('YYYY-MM-DD'));
  const [shiftLabel, setShiftLabel] = useState('Full Day');
  const [openingCash, setOpeningCash] = useState('0');
  const [countedCash, setCountedCash] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const { data: preview, isLoading } = useQuery({
    queryKey: ['shiftClosePreview', dateKey],
    queryFn: () => api.get(`/shift-close/preview?date=${dateKey}`).then((r) => r.data),
  });

  const { data: history = [] } = useQuery({
    queryKey: ['shiftCloseHistory'],
    queryFn: () => api.get('/shift-close').then((r) => r.data || []),
    enabled: canViewHistory,
  });

  const expectedDrawerCash = Number(((Number(openingCash) || 0) + (preview?.expectedCashFromSales || 0)).toFixed(2));
  const hasCounted = countedCash !== '' && Number.isFinite(Number(countedCash));
  const discrepancy = hasCounted ? Number((Number(countedCash) - expectedDrawerCash).toFixed(2)) : 0;

  const handleClose = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post('/shift-close', {
        dateKey,
        shiftLabel,
        openingCash: Number(openingCash) || 0,
        countedCash: Number(countedCash),
        notes,
      });
      toast.success('Shift handover saved');
      setCountedCash('');
      setNotes('');
      queryClient.invalidateQueries({ queryKey: ['shiftCloseHistory'] });
      queryClient.invalidateQueries({ queryKey: ['shiftClosePreview'] });
    } catch (err) {
      toast.error(err.message || 'Could not save shift close');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center font-display text-2xl font-bold text-gray-900">
          <Calculator className="mr-2.5 text-teal-700" size={24} />
          Day-End Closing (Z-Report)
        </h1>
        <input
          type="date"
          value={dateKey}
          onChange={(e) => setDateKey(e.target.value)}
          className="h-9 rounded-lg border border-gray-200 bg-white px-3 text-xs font-medium"
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="space-y-4 rounded-2xl border border-medstore-border bg-white p-5 card-shadow">
          <h2 className="font-display text-sm font-bold text-gray-900">Expected Summary ({dateKey})</h2>
          {isLoading ? (
            <div className="py-6 text-center text-xs text-gray-400">Calculating totals...</div>
          ) : (
            <div className="space-y-2 text-sm">
              {[
                ['Bills Completed', preview?.salesCount || 0, 'text-gray-900'],
                ['Voided Bills', preview?.voidedCount || 0, preview?.voidedCount > 0 ? 'text-red-600' : 'text-gray-500'],
                ['Cash Sales', formatNPR(preview?.breakdown?.cash || 0), 'text-emerald-700 font-semibold'],
                ['eSewa', formatNPR(preview?.breakdown?.esewa || 0), 'text-emerald-700'],
                ['Khalti', formatNPR(preview?.breakdown?.khalti || 0), 'text-purple-700'],
                ['Fonepay / QR', formatNPR(preview?.breakdown?.qr || 0), 'text-blue-700'],
                ['Card', formatNPR(preview?.breakdown?.card || 0), 'text-gray-700'],
                ['Udharo (Credit)', formatNPR(preview?.breakdown?.credit || 0), 'text-amber-700'],
                ['Discounts Given', `-${formatNPR(preview?.totalDiscounts || 0)}`, 'text-gray-600'],
                ['Sales Returns (Cash out)', `-${formatNPR(preview?.totalReturns || 0)}`, 'text-red-600'],
              ].map(([label, val, cls]) => (
                <div key={label} className="flex items-center justify-between border-b border-gray-50 py-1 text-xs">
                  <span className="text-gray-600">{label}</span>
                  <span className={`font-mono tabular-nums ${cls}`}>{val}</span>
                </div>
              ))}
              <div className="flex items-center justify-between pt-2 font-bold text-gray-900">
                <span>Total Sales</span>
                <span className="font-mono text-base tabular-nums text-teal-800">{formatNPR(preview?.totalSalesAmount || 0)}</span>
              </div>
            </div>
          )}
        </div>

        <form onSubmit={handleClose} className="space-y-4 rounded-2xl border border-medstore-border bg-white p-5 card-shadow">
          <h2 className="font-display text-sm font-bold text-gray-900">Physical Cash Count</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Shift Label" value={shiftLabel} onChange={(e) => setShiftLabel(e.target.value)} placeholder="Morning / Full Day" />
            <Input label="Opening Drawer Cash (NPR)" type="number" min="0" step="0.01" value={openingCash} onChange={(e) => setOpeningCash(e.target.value)} />
          </div>

          <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
            <span className="text-gray-600">Expected Cash in Drawer</span>
            <span className="font-mono text-lg font-bold tabular-nums text-gray-900">{formatNPR(expectedDrawerCash)}</span>
          </div>

          <Input
            label="Actual Counted Cash (NPR) *"
            type="number"
            min="0"
            step="0.01"
            required
            placeholder="Count cash in drawer..."
            value={countedCash}
            onChange={(e) => setCountedCash(e.target.value)}
          />

          {hasCounted && (
            <div
              className={`rounded-xl border px-4 py-2.5 text-sm font-semibold ${
                Math.abs(discrepancy) < 0.01
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : discrepancy > 0
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              {Math.abs(discrepancy) < 0.01
                ? 'Balanced — exact match!'
                : discrepancy > 0
                  ? `Cash Over: +${formatNPR(discrepancy)}`
                  : `Cash Short: -${formatNPR(Math.abs(discrepancy))}`}
            </div>
          )}

          <Input label="Handover Note (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Paid Rs. 200 for tea/courier" />

          <Button type="submit" fullWidth isLoading={saving}>
            <CheckCircle2 size={15} className="mr-1.5" /> Save Shift Closing
          </Button>
        </form>
      </div>

      {canViewHistory && (
        <div className="overflow-hidden rounded-2xl border border-medstore-border bg-white card-shadow">
          <div className="border-b border-gray-100 px-5 py-3 text-xs font-bold uppercase tracking-wider text-gray-500">
            Recent Closings
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  <th className="px-5 py-2.5">Date / Shift</th>
                  <th className="px-4 py-2.5">Closed By</th>
                  <th className="px-4 py-2.5 text-right">Expected</th>
                  <th className="px-4 py-2.5 text-right">Counted</th>
                  <th className="px-4 py-2.5 text-right">Diff</th>
                  <th className="px-5 py-2.5 text-right">Total Sales</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr><td colSpan={6} className="py-8 text-center text-xs text-gray-500">No closings saved yet.</td></tr>
                ) : history.map((h) => {
                  const short = h.discrepancy < -0.01;
                  const over = h.discrepancy > 0.01;
                  return (
                    <tr key={h._id} className={`border-b border-gray-50 ${short ? 'bg-red-50/40' : over ? 'bg-amber-50/40' : ''}`}>
                      <td className="px-5 py-2.5">
                        <div className="text-xs font-semibold" data-cal={dateSystem}>{formatDate(h.dateKey)} · {h.shiftLabel}</div>
                        <div className="text-[11px] text-gray-500">{formatDateTime(h.createdAt)}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs">{h.closedBy?.name || '—'}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{formatNPR(h.expectedCash)}</td>
                      <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">{formatNPR(h.countedCash)}</td>
                      <td className={`px-4 py-2.5 text-right font-mono text-xs font-bold tabular-nums ${short ? 'text-red-600' : over ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {h.discrepancy > 0 ? `+${formatNPR(h.discrepancy)}` : formatNPR(h.discrepancy)}
                      </td>
                      <td className="px-5 py-2.5 text-right font-mono text-xs font-semibold tabular-nums">{formatNPR(h.totalSalesAmount)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
