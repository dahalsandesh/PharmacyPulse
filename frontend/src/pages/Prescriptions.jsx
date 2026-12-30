import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, FileCheck2, Paperclip, Plus, Printer, Search, Upload, X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { formatDate } from '@/utils/formatters';
import { downloadCsvExport } from '@/utils/exportCsv';
import { uploadFileToR2 } from '@/utils/uploadFile';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';

const SCHEDULES = [
  ['all', 'All'],
  ['narcotic', 'Narcotic'],
  ['psychotropic', 'Psychotropic'],
  ['antibiotic', 'Antibiotic'],
  ['rx', 'Rx'],
];

const BADGE_CLASS = {
  narcotic: 'bg-red-50 text-red-700',
  psychotropic: 'bg-red-50 text-red-700',
  antibiotic: 'bg-amber-50 text-amber-800',
  rx: 'bg-blue-50 text-blue-700',
};

export default function Prescriptions() {
  const queryClient = useQueryClient();
  const [schedule, setSchedule] = useState('all');
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [form, setForm] = useState({
    medicineName: '',
    batchNumber: '',
    schedule: 'antibiotic',
    quantityDispensed: '1',
    patientName: '',
    patientAge: '',
    patientPhone: '',
    doctorName: '',
    nmcNumber: '',
    invoiceNumber: '',
    attachmentUrl: '',
    attachmentName: '',
  });

  const { data = [], isLoading, error } = useQuery({
    queryKey: ['prescriptions', schedule, search],
    queryFn: () => {
      const p = new URLSearchParams();
      if (schedule !== 'all') p.set('schedule', schedule);
      if (search.trim()) p.set('search', search.trim());
      return api.get(`/prescriptions?${p.toString()}`).then((r) => r.data || []);
    },
  });

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      setSaving(true);
      await api.post('/prescriptions', {
        ...form,
        quantityDispensed: Number(form.quantityDispensed) || 1,
      });
      toast.success('Prescription entry recorded');
      setShowAdd(false);
      setForm({
        medicineName: '', batchNumber: '', schedule: 'antibiotic', quantityDispensed: '1',
        patientName: '', patientAge: '', patientPhone: '', doctorName: '', nmcNumber: '',
        invoiceNumber: '', attachmentUrl: '', attachmentName: '',
      });
      queryClient.invalidateQueries({ queryKey: ['prescriptions'] });
    } catch (err) {
      toast.error(err.message || 'Could not save entry');
    } finally {
      setSaving(false);
    }
  };

  if (error) {
    return (
      <div className="max-w-xl rounded-2xl border border-gray-200 bg-white p-6 text-sm text-gray-700 card-shadow">
        <div className="font-display text-base font-bold text-gray-900">DDA Prescription Register Not Enabled</div>
        <p className="mt-1 text-xs text-gray-500">Ask SuperAdmin to enable the DDA Register module for this pharmacy.</p>
      </div>
    );
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center font-display text-2xl font-bold text-gray-900">
          <FileCheck2 className="mr-2.5 text-teal-700" size={24} />
          DDA Prescription Register
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadCsvExport('prescriptions')}>
            <Download size={14} className="mr-1.5" /> CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer size={14} className="mr-1.5" /> Print
          </Button>
          <Button size="sm" onClick={() => setShowAdd(true)}>
            <Plus size={15} className="mr-1" /> Add Entry
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {SCHEDULES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSchedule(id)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                schedule === id ? 'bg-teal-700 text-white' : 'border border-gray-200 bg-white text-gray-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={15} />
          <input
            type="text"
            placeholder="Search medicine, patient, doctor..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9 w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 text-xs focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-medstore-border bg-white card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Medicine / Batch</th>
                <th className="px-4 py-2.5">Class</th>
                <th className="px-4 py-2.5 text-center">Qty</th>
                <th className="px-4 py-2.5">Patient</th>
                <th className="px-4 py-2.5">Doctor / NMC</th>
                <th className="px-4 py-2.5">Bill</th>
                <th className="px-4 py-2.5 text-center">Scan</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} className="py-10 text-center text-xs text-gray-400">Loading register...</td></tr>
              ) : data.length === 0 ? (
                <tr><td colSpan={8} className="py-10 text-center text-xs text-gray-500">No prescription records logged yet.</td></tr>
              ) : data.map((row) => (
                <tr key={row._id} className="border-b border-gray-50 hover:bg-gray-50/50">
                  <td className="px-4 py-2.5 text-xs whitespace-nowrap">{formatDate(row.prescriptionDate)}</td>
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-gray-900">{row.medicineName}</div>
                    {row.batchNumber && <div className="font-mono text-[11px] text-gray-500">{row.batchNumber}</div>}
                  </td>
                  <td className="px-4 py-2.5">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${BADGE_CLASS[row.schedule] || 'bg-gray-100 text-gray-700'}`}>
                      {row.schedule}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-center font-semibold tabular-nums">{row.quantityDispensed}</td>
                  <td className="px-4 py-2.5 text-xs">
                    <div className="font-medium text-gray-900">{row.patientName}</div>
                    <div className="text-gray-500">{[row.patientAge, row.patientPhone].filter(Boolean).join(' · ') || '—'}</div>
                  </td>
                  <td className="px-4 py-2.5 text-xs">
                    <div className="font-medium text-gray-900">{row.doctorName}</div>
                    <div className="font-mono text-gray-500">{row.nmcNumber ? `NMC ${row.nmcNumber}` : '—'}</div>
                  </td>
                  <td className="px-4 py-2.5 font-mono text-xs text-gray-600">{row.invoiceNumber || '—'}</td>
                  <td className="px-4 py-2.5 text-center">
                    {row.attachmentUrl ? (
                      <a
                        href={row.attachmentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-teal-700 hover:bg-teal-50"
                        title={row.attachmentName || 'View prescription'}
                      >
                        <Paperclip size={13} /> View
                      </a>
                    ) : (
                      <span className="text-xs text-gray-300">—</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="Log Controlled / Rx Dispensing" maxWidth="max-w-lg">
        <form onSubmit={handleSave} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Medicine Name *" required value={form.medicineName} onChange={(e) => setForm((f) => ({ ...f, medicineName: e.target.value }))} />
            <Input label="Batch No" value={form.batchNumber} onChange={(e) => setForm((f) => ({ ...f, batchNumber: e.target.value }))} />
            <label className="block text-sm font-medium">
              Drug Class
              <select value={form.schedule} onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))} className="mt-1 h-10 w-full rounded-lg border border-gray-300 bg-white px-3 text-sm">
                <option value="narcotic">Narcotic</option>
                <option value="psychotropic">Psychotropic</option>
                <option value="antibiotic">Antibiotic</option>
                <option value="rx">Prescription (Rx)</option>
              </select>
            </label>
            <Input label="Qty Dispensed *" type="number" min="0.01" step="any" required value={form.quantityDispensed} onChange={(e) => setForm((f) => ({ ...f, quantityDispensed: e.target.value }))} />
            <Input label="Patient Name *" required value={form.patientName} onChange={(e) => setForm((f) => ({ ...f, patientName: e.target.value }))} />
            <Input label="Patient Phone / Age" value={form.patientPhone} onChange={(e) => setForm((f) => ({ ...f, patientPhone: e.target.value }))} />
            <Input label="Doctor Name *" required value={form.doctorName} onChange={(e) => setForm((f) => ({ ...f, doctorName: e.target.value }))} />
            <Input label="NMC Registration No" value={form.nmcNumber} onChange={(e) => setForm((f) => ({ ...f, nmcNumber: e.target.value }))} />
          </div>
          <Input label="Linked Bill No (optional)" value={form.invoiceNumber} onChange={(e) => setForm((f) => ({ ...f, invoiceNumber: e.target.value }))} />
          <div className="space-y-1">
            <span className="block text-sm font-medium text-gray-700">Prescription Scan / Photo (optional)</span>
            {form.attachmentUrl ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-teal-100 bg-teal-50/60 px-3 py-2 text-xs text-teal-900">
                <a href={form.attachmentUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-w-0 items-center gap-1.5 font-medium hover:underline">
                  <Paperclip size={13} className="shrink-0" />
                  <span className="truncate">{form.attachmentName || 'Uploaded prescription'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setForm((f) => ({ ...f, attachmentUrl: '', attachmentName: '' }))}
                  className="shrink-0 rounded p-0.5 text-teal-700 hover:bg-teal-100"
                  title="Remove attachment"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-xs font-medium text-gray-700 hover:border-teal-500 hover:text-teal-700">
                <Upload size={14} />
                <span>{uploading ? 'Uploading...' : 'Upload PNG, JPG, WebP, or PDF (max 5 MB)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  className="hidden"
                  disabled={uploading}
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    try {
                      setUploading(true);
                      const uploaded = await uploadFileToR2(file, { folder: 'prescriptions', allowPdf: true });
                      if (uploaded?.url) {
                        setForm((f) => ({ ...f, attachmentUrl: uploaded.url, attachmentName: uploaded.name || file.name }));
                        toast.success('Prescription attached');
                      }
                    } catch {
                      // Error toast shown by helper
                    } finally {
                      setUploading(false);
                    }
                  }}
                />
              </label>
            )}
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button type="submit" isLoading={saving} disabled={uploading}>Save Entry</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
