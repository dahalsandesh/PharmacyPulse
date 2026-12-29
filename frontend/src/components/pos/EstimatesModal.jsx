import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, FileText, Printer, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import Modal from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import api from '@/services/api';
import { formatNPR, formatDateTime } from '@/utils/formatters';

export default function EstimatesModal({ isOpen, onClose, onPreviewSlip, onConverted }) {
  const queryClient = useQueryClient();
  const [busyId, setBusyId] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['estimates'],
    queryFn: () => api.get('/estimates').then((r) => r.data || []),
    enabled: isOpen,
  });

  const handleConvert = async (estimate) => {
    try {
      setBusyId(estimate._id);
      const res = await api.post(`/estimates/${estimate._id}/convert`, { paymentMethod: 'cash' });
      toast.success(`Converted to Sale ${res.data?.sale?.invoiceNumber || ''}`);
      queryClient.invalidateQueries({ queryKey: ['estimates'] });
      queryClient.invalidateQueries({ queryKey: ['medicinesSearch'] });
      onConverted?.(res.data);
    } catch (err) {
      toast.error(err.message || 'Could not convert estimate');
    } finally {
      setBusyId('');
    }
  };

  const handleCancel = async (estimate) => {
    try {
      setBusyId(estimate._id);
      await api.delete(`/estimates/${estimate._id}`);
      toast.success('Estimate cancelled');
      queryClient.invalidateQueries({ queryKey: ['estimates'] });
    } catch (err) {
      toast.error(err.message || 'Could not cancel estimate');
    } finally {
      setBusyId('');
    }
  };

  const estimates = Array.isArray(data) ? data : [];

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Saved Estimate Bills" maxWidth="max-w-2xl">
      <div className="max-h-[65vh] space-y-3 overflow-y-auto pr-1">
        {isLoading ? (
          <div className="py-10 text-center text-sm text-gray-500">Loading estimates...</div>
        ) : estimates.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-500">
            <FileText size={32} className="mx-auto mb-2 text-gray-300" />
            No saved estimates yet. Add items to the cart and click &ldquo;Save Estimate&rdquo;.
          </div>
        ) : (
          estimates.map((est) => (
            <div key={est._id} className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-gray-900">{est.estimateNumber}</span>
                    <Badge color={est.status === 'converted' ? 'green' : est.status === 'cancelled' ? 'red' : 'amber'}>
                      {est.status}
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-xs text-gray-500">
                    {formatDateTime(est.createdAt)}
                    {est.customerName ? ` • ${est.customerName}` : ''}
                    {` • ${est.items?.length || 0} item(s)`}
                  </div>
                </div>
                <div className="text-right font-mono text-sm font-bold text-teal-800">
                  {formatNPR(est.totalAmount)}
                </div>
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    onPreviewSlip?.({
                      isEstimate: true,
                      billType: 'estimate',
                      estimateNumber: est.estimateNumber,
                      dateRaw: est.createdAt,
                      customerName: est.customerName,
                      items: est.items,
                      subtotal: est.subtotal,
                      discount: est.discount,
                      taxAmount: est.taxAmount,
                      vatEnabled: est.vatEnabled,
                      total: est.totalAmount,
                      taxDisclaimer: est.taxDisclaimer,
                    })
                  }
                >
                  <Printer size={13} className="mr-1" /> Print / Share
                </Button>
                {est.status === 'draft' && (
                  <>
                    <Button size="sm" isLoading={busyId === est._id} onClick={() => handleConvert(est)}>
                      <CheckCircle2 size={13} className="mr-1" /> Convert to Sale
                    </Button>
                    <button
                      type="button"
                      disabled={busyId === est._id}
                      onClick={() => handleCancel(est)}
                      className="rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      <Trash2 size={13} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
