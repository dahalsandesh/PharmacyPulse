import React from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import { t } from '@/utils/i18n';
import { formatNPR, formatDate } from '@/utils/formatters';
import { useBranding } from '@/utils/branding';
import { printBill } from '@/utils/printBill';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';

const SaleDetailModal = ({ saleId, onClose }) => {
  const brand = useBranding();
  const { data: saleDetail, isLoading: isLoadingDetail } = useQuery({
    // Own key: SalesReturn caches ['sale', id] in a different shape
    queryKey: ['sale-detail', saleId],
    queryFn: () => api.get(`/sales/${saleId}`).then(res => res.data),
    enabled: !!saleId,
  });

  return (
      <Modal 
        isOpen={!!saleId} 
        onClose={onClose} 
        title={`Invoice ${saleDetail?.invoiceNumber || ''}`}
        maxWidth="max-w-2xl"
      >
        {isLoadingDetail ? (
          <div className="p-12 text-center text-gray-400">Loading order details...</div>
        ) : saleDetail ? (
          <div className="p-1 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-gray-50 rounded-xl">
              <div>
                <label className="text-[10px] text-gray-400 uppercase font-bold">{t('Date')}</label>
                <div className="text-sm font-medium">{formatDate(saleDetail.saleDate)}</div>
              </div>
              <div>
                <label className="text-[10px] text-gray-400 uppercase font-bold">Payment</label>
                <div className="text-sm font-medium uppercase">{saleDetail.paymentMethod}</div>
              </div>
              <div>
                <label className="text-[10px] text-gray-400 uppercase font-bold">Sold By</label>
                <div className="text-sm font-medium">{saleDetail.soldBy?.name || 'N/A'}</div>
              </div>
              <div>
                <label className="text-[10px] text-gray-400 uppercase font-bold">{t('Status')}</label>
                <div>
                   <Badge color={saleDetail.isVoided ? 'red' : 'green'}>
                     {saleDetail.isVoided ? 'VOIDED' : 'COMPLETED'}
                   </Badge>
                </div>
              </div>
              {saleDetail.customerName && (
                <div className="col-span-2 sm:col-span-4 border-t border-gray-200 pt-2 text-xs text-gray-600">
                  Customer: <span className="font-semibold text-gray-900">{saleDetail.customerName}</span>
                </div>
              )}
              {saleDetail.paymentMethod === 'split' && (
                <div className="col-span-2 sm:col-span-4 flex flex-wrap gap-x-4 gap-y-1 border-t border-gray-200 pt-2 text-xs text-gray-600">
                  <span>Cash: <strong className="text-gray-900">{formatNPR(saleDetail.cashAmount || 0)}</strong></span>
                  <span>Digital: <strong className="text-teal-800">{formatNPR(saleDetail.digitalAmount || 0)}</strong></span>
                  <span>Udharo: <strong className="text-amber-700">{formatNPR(saleDetail.creditAmount || 0)}</strong></span>
                </div>
              )}
              {saleDetail.isVoided && saleDetail.voidReason && (
                <div className="col-span-2 sm:col-span-4 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs text-red-700">
                  Void reason: {saleDetail.voidReason}
                </div>
              )}
            </div>

            <div className="overflow-hidden border border-gray-100 rounded-xl">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-50/50">
                  <tr className="text-gray-500 font-medium">
                    <th className="py-3 px-4">Medicine</th>
                    <th className="py-3 px-4 text-center">Qty</th>
                    <th className="py-3 px-4 text-right">{t('Price')}</th>
                    <th className="py-3 px-4 text-right">{t('Total')}</th>
                  </tr>
                </thead>
                <tbody>
                  {saleDetail.items?.map((item, i) => (
                    <tr key={i} className="border-t border-gray-50">
                      <td className="py-3 px-4 font-medium text-gray-900">{item.medicineName}</td>
                      <td className="py-3 px-4 text-center font-bold">{item.quantity}</td>
                      <td className="py-3 px-4 text-right">{formatNPR(item.unitPrice)}</td>
                      <td className="py-3 px-4 text-right font-bold">{formatNPR(item.lineTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex flex-col items-end space-y-2 pr-4">
              <div className="flex justify-between w-48 text-sm">
                <span className="text-gray-500">{t('Subtotal')}</span>
                <span className="font-medium text-gray-900">{formatNPR(saleDetail.subtotal ?? (saleDetail.totalAmount + (saleDetail.discount || 0) - (saleDetail.taxAmount || 0)))}</span>
              </div>
              {(saleDetail.discount || 0) > 0 && (
                <div className="flex justify-between w-48 text-sm text-red-500">
                  <span>{t('Discount')}</span>
                  <span>-{formatNPR(saleDetail.discount)}</span>
                </div>
              )}
              {(saleDetail.taxAmount || 0) > 0 && (
                <div className="flex justify-between w-48 text-sm text-emerald-700">
                  <span>VAT (13%)</span>
                  <span>{formatNPR(saleDetail.taxAmount)}</span>
                </div>
              )}
              <div className="flex justify-between w-48 text-lg font-bold text-medstore-teal border-t border-gray-100 pt-2">
                <span>TOTAL</span>
                <span>{formatNPR(saleDetail.totalAmount)}</span>
              </div>
              {saleDetail.taxDisclaimer && (
                <p className="text-[10px] text-gray-500 max-w-xs text-right">{saleDetail.taxDisclaimer}</p>
              )}
            </div>

            <div className="flex justify-end pt-4 space-x-3">
              <Button variant="outline" onClick={onClose}>Close</Button>
              <Button
                variant="outline"
                onClick={() =>
                  printBill(
                    {
                      isEstimate: saleDetail.billType !== 'tax_invoice',
                      billType: saleDetail.billType || 'estimate',
                      invoice: saleDetail.invoiceNumber,
                      pharmacy: brand.appName,
                      dateRaw: saleDetail.saleDate,
                      payment: saleDetail.paymentMethod,
                      customerName: saleDetail.customerName,
                      items: saleDetail.items || [],
                      subtotal: saleDetail.subtotal ?? saleDetail.totalAmount + (saleDetail.discount || 0),
                      discount: saleDetail.discount || 0,
                      taxAmount: saleDetail.taxAmount || 0,
                      vatEnabled: saleDetail.vatEnabled || false,
                      total: saleDetail.totalAmount,
                      taxDisclaimer: saleDetail.taxDisclaimer,
                    },
                    brand,
                  )
                }
              >
                Print Slip
              </Button>
            </div>
          </div>
        ) : (
          <div className="p-12 text-center text-red-500">Could not load this invoice.</div>
        )}
      </Modal>
  );
};

export default SaleDetailModal;
