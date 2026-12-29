import { TableView } from '@/components/ui/TableView';
import { t } from '@/utils/i18n';
import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Plus, Search, Check, Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'react-hot-toast';
import api from '@/services/api';
import { formatNPR, formatDate, formatDateTime } from '@/utils/formatters';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';

const REASON_OPTIONS = [
  { value: 'damaged', label: 'Damaged' },
  { value: 'expired', label: 'Expired' },
  { value: 'quality_issue', label: 'Quality Issue' },
  { value: 'cold_chain_break', label: 'Cold Chain Break' },
  { value: 'other', label: 'Other' },
];

const REASON_LABELS = Object.fromEntries(REASON_OPTIONS.map((r) => [r.value, r.label]));

const DamageLog = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [searchTerm, setSearchTerm] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [preselect, setPreselect] = useState({ medicineId: '', batchId: '' });

  useEffect(() => {
    const medId = searchParams.get('medicineId') || '';
    const batchId = searchParams.get('batchId') || '';
    const shouldOpen = searchParams.get('open') === '1';
    if (medId || batchId || shouldOpen) {
      setPreselect({ medicineId: medId, batchId });
      setIsAddModalOpen(true);
    }
  }, [searchParams]);

  const closeModal = () => {
    setIsAddModalOpen(false);
    setPreselect({ medicineId: '', batchId: '' });
    if (searchParams.toString()) {
      setSearchParams({}, { replace: true });
    }
  };

  const { data, isLoading } = useQuery({
    queryKey: ['damageLogs'],
    queryFn: () => api.get('/damage?limit=1000'),
  });

  const logs = data?.data || [];

  const q = searchTerm.toLowerCase();
  const filteredLogs = logs.filter((log) => {
    const medName = String(log.medicineName || log.medicineId?.name || '').toLowerCase();
    const batch = String(log.batchNumber || '').toLowerCase();
    return medName.includes(q) || batch.includes(q);
  });

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-gray-900 flex items-center">
          <AlertTriangle className="mr-2.5 text-red-500" size={24} />
          Damage &amp; Write-off Logs
        </h1>

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              placeholder="Search medicine or batch..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-gray-200 rounded-lg py-2 pl-9 pr-4 text-sm focus:outline-none focus:ring-1 focus:ring-medstore-teal"
            />
          </div>
          <Button variant="danger" className="h-10 w-full sm:w-auto shrink-0" onClick={() => setIsAddModalOpen(true)}>
            <Plus size={16} className="mr-1.5" />
            Record Damage
          </Button>
        </div>
      </div>

      <div className="bg-white border border-medstore-border rounded-2xl card-shadow overflow-hidden">
        {isLoading ? (
          <div className="p-10 text-center text-sm text-gray-400">Loading damage logs...</div>
        ) : (
          <div className="overflow-x-auto">
            <TableView>
              <table className="w-full text-left border-collapse text-sm min-w-[700px]">
                <thead>
                  <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">
                    <th className="py-3 px-5">{t('Date')}</th>
                    <th className="py-3 px-4">Medicine Item</th>
                    <th className="py-3 px-4">Batch No</th>
                    <th className="py-3 px-4 text-center">{t('Quantity')}</th>
                    <th className="py-3 px-4">Reason</th>
                    <th className="py-3 px-4 text-right">Estimated Loss</th>
                    <th className="py-3 px-5 text-right">Logged By</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLogs.map((log) => {
                    const medName = log.medicineName || log.medicineId?.name || '—';
                    const lossVal = log.valueWrittenOff ?? log.totalLossValue ?? 0;
                    const isExpired = log.reason === 'expired';
                    return (
                      <tr
                        key={log._id}
                        className={`border-b border-gray-50 transition-colors ${
                          isExpired ? 'bg-amber-50/30 hover:bg-amber-50/60' : 'bg-red-50/25 hover:bg-red-50/50'
                        }`}
                      >
                        <td className="py-3 px-5 text-xs text-gray-600 whitespace-nowrap">{formatDateTime(log.logDate)}</td>
                        <td className="py-3 px-4 font-semibold text-gray-900">{medName}</td>
                        <td className="py-3 px-4 text-gray-500 font-mono text-xs">{log.batchNumber || '—'}</td>
                        <td className="py-3 px-4 text-center font-bold tabular-nums text-red-600">-{log.quantity}</td>
                        <td className="py-3 px-4">
                          <Badge color={isExpired ? 'amber' : 'red'} className="uppercase text-[10px]">
                            {REASON_LABELS[log.reason] || log.reason}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold tabular-nums text-gray-900 whitespace-nowrap">
                          {formatNPR(lossVal)}
                        </td>
                        <td className="py-3 px-5 text-right text-xs text-gray-500 whitespace-nowrap">
                          {log.loggedBy?.name || 'System'}
                        </td>
                      </tr>
                    );
                  })}
                  {filteredLogs.length === 0 && (
                    <tr>
                      <td colSpan="7" className="py-12 text-center text-gray-400">
                        <AlertTriangle className="mx-auto h-10 w-10 text-gray-300 mb-2" />
                        <p className="text-sm font-medium text-gray-600">No damage logs recorded</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableView>
          </div>
        )}
      </div>

      {/* RECORD DAMAGE MODAL */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={closeModal}
        title="Record Stock Damage / Expiry"
        maxWidth="max-w-lg"
      >
        <AddDamageForm
          key={`${preselect.medicineId}-${preselect.batchId}`}
          initialMedicineId={preselect.medicineId}
          initialBatchId={preselect.batchId}
          onSuccess={closeModal}
        />
      </Modal>
    </div>
  );
};

const AddDamageForm = ({ initialMedicineId = '', initialBatchId = '', onSuccess }) => {
  const queryClient = useQueryClient();
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedMed, setSelectedMed] = useState(initialMedicineId ? { _id: initialMedicineId, name: 'Loading...' } : null);
  const [selectedBatch, setSelectedBatch] = useState(null);

  const { register, handleSubmit, setValue, formState: { errors } } = useForm({
    defaultValues: { reason: 'damaged', quantity: 1, notes: '' },
  });

  const { data: searchResults = [], isLoading: isSearching } = useQuery({
    queryKey: ['damageMedicinesSearch', searchTerm],
    queryFn: () => {
      const q = encodeURIComponent(searchTerm || '');
      return api.get(`/medicines?search=${q}&limit=15`).then((res) => res.data || []);
    },
    enabled: !selectedMed,
  });

  const { data: medDetail, isLoading: isLoadingBatches } = useQuery({
    queryKey: ['medicineDetail', selectedMed?._id],
    queryFn: () => api.get(`/medicines/${selectedMed._id}`).then((res) => res.data),
    enabled: !!selectedMed?._id,
  });

  // Hydrate preselected medicine name & exact batch when coming from Dashboard "Write Off"
  useEffect(() => {
    if (!medDetail) return;
    if (selectedMed?._id === medDetail._id && selectedMed.name !== medDetail.name) {
      setSelectedMed(medDetail);
    }
    if (initialBatchId && !selectedBatch) {
      const match = (medDetail.activeBatches || []).find((b) => String(b._id) === String(initialBatchId));
      if (match) {
        setSelectedBatch(match);
        const isExp = match.expiryDate && new Date(match.expiryDate) < new Date();
        setValue('reason', isExp ? 'expired' : 'damaged');
        setValue('quantity', match.quantity || 1);
      }
    }
  }, [medDetail, initialBatchId, selectedBatch, selectedMed, setValue]);

  const mutation = useMutation({
    mutationFn: (payload) => api.post('/damage', payload),
    onSuccess: () => {
      toast.success('Damage recorded');
      queryClient.invalidateQueries({ queryKey: ['damageLogs'] });
      queryClient.invalidateQueries({ queryKey: ['medicines'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardData'] });
      onSuccess();
    },
    onError: (err) => toast.error(err.message || 'Error recording damage'),
  });

  const handleSelectMed = (med) => {
    setSelectedMed(med);
    setSelectedBatch(null);
    setSearchTerm('');
  };

  const onSubmit = (form) => {
    if (!selectedBatch) return toast.error('Select a batch');
    mutation.mutate({
      batchId: selectedBatch._id,
      quantity: parseInt(form.quantity, 10),
      reason: form.reason,
      notes: form.notes,
    });
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {!selectedMed ? (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">Search Medicine</label>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
            <input
              type="text"
              autoFocus
              placeholder="Type medicine name..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-300 rounded-lg text-sm outline-none focus:ring-2 focus:ring-medstore-teal"
            />
          </div>

          {/* Inline list prevents modal clipping and double scrollbars */}
          <div className="max-h-60 overflow-y-auto rounded-lg border border-gray-200 divide-y divide-gray-100 bg-white">
            {isSearching ? (
              <div className="p-4 text-center text-xs text-gray-500">Searching medicines...</div>
            ) : searchResults.length === 0 ? (
              <div className="p-4 text-center text-xs text-gray-500">No medicines found</div>
            ) : (
              searchResults.map((m) => (
                <button
                  key={m._id}
                  type="button"
                  onClick={() => handleSelectMed(m)}
                  className="w-full text-left px-3 py-2.5 hover:bg-teal-50/60 text-sm flex items-center justify-between transition-colors"
                >
                  <span className="font-medium text-gray-900 truncate pr-2">{m.name}</span>
                  <span className="text-xs font-medium text-gray-500 shrink-0 tabular-nums">
                    {m.currentStock} {m.unit}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      ) : (
        <div className="p-3 bg-teal-50 border border-teal-100 rounded-lg flex justify-between items-center">
          <div className="flex items-center min-w-0">
            <Check size={16} className="text-teal-600 mr-2 shrink-0" />
            <span className="text-sm font-bold text-teal-900 truncate">{selectedMed.name}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedMed(null);
              setSelectedBatch(null);
            }}
            className="text-xs font-semibold text-teal-700 hover:underline ml-3 shrink-0"
          >
            Change
          </button>
        </div>
      )}

      {selectedMed && (
        <div className="space-y-2">
          <label className="block text-sm font-medium text-gray-700">Select Batch</label>
          <div className="space-y-2 max-h-48 overflow-y-auto pr-0.5">
            {isLoadingBatches ? (
              <div className="p-3 text-center text-xs text-gray-400">Loading batches...</div>
            ) : !(medDetail?.activeBatches?.length) ? (
              <div className="p-3 text-center text-xs text-amber-800 bg-amber-50 rounded-lg border border-amber-200">
                No active batches found for this medicine.
              </div>
            ) : (
              medDetail.activeBatches.map((b) => {
                const isExp = b.expiryDate && new Date(b.expiryDate) < new Date();
                const isSelected = selectedBatch?._id === b._id;
                return (
                  <button
                    key={b._id || b.batchNumber}
                    type="button"
                    onClick={() => setSelectedBatch(b)}
                    className={`w-full p-3 text-left border-2 rounded-xl transition-all flex items-center justify-between gap-3 ${
                      isSelected
                        ? 'border-medstore-teal bg-teal-50'
                        : isExp
                          ? 'border-red-200 bg-red-50/40 hover:border-red-300'
                          : 'border-gray-100 hover:border-gray-200'
                    }`}
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-gray-700">{b.batchNumber}</div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        Exp: <span className={isExp ? 'font-semibold text-red-600' : ''}>{b.expiryDate ? formatDate(b.expiryDate) : '—'}</span>
                        {' · '}Cost: {formatNPR(b.purchasePrice || 0)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-bold tabular-nums text-gray-900">{b.quantity}</div>
                      <div className="text-[10px] text-gray-500">left</div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {selectedBatch && (
        <div className="space-y-4 pt-3 border-t border-gray-100">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500">Reason</label>
              <select
                {...register('reason')}
                className="w-full h-10 px-3 bg-gray-50 border border-gray-300 rounded-lg text-sm outline-none focus:ring-1 focus:ring-medstore-teal"
              >
                {REASON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>
            <Input
              label={`Qty to remove (max ${selectedBatch.quantity})`}
              type="number"
              min="1"
              max={selectedBatch.quantity}
              {...register('quantity', { required: true, min: 1, max: selectedBatch.quantity })}
              error={errors.quantity && `Enter 1 to ${selectedBatch.quantity}`}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-semibold uppercase tracking-wider text-gray-500">Notes (Optional)</label>
            <textarea
              {...register('notes')}
              className="w-full p-2.5 bg-gray-50 border border-gray-300 rounded-lg text-sm outline-none focus:ring-1 focus:ring-medstore-teal resize-none"
              rows={2}
              placeholder="Additional notes..."
            />
          </div>
          <Button type="submit" variant="danger" fullWidth isLoading={mutation.isPending}>
            <Save size={16} className="mr-1.5" /> Confirm Write-off
          </Button>
        </div>
      )}
    </form>
  );
};

export default DamageLog;
