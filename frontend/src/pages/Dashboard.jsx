import SaleDetailModal from '@/components/SaleDetailModal';
import { t } from '@/utils/i18n';
import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, Navigate } from 'react-router-dom';
import dayjs from 'dayjs';
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  X,
  ArrowRight,
  ShoppingCart,
  PackagePlus,
  ClipboardX,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import api from '@/services/api';
import { formatNPR, formatDate } from '@/utils/formatters';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

const Dashboard = () => {
  const [selectedSaleId, setSelectedSaleId] = useState(null);
  const [showAlerts, setShowAlerts] = useState(true);
  const navigate = useNavigate();
  const { user } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);

  const effectiveRole =
    user?.role === 'admin'
      ? (['admin', 'manager', 'staff'].includes(viewAsRole) ? viewAsRole : 'admin')
      : user?.role === 'manager'
        ? (viewAsRole === 'staff' ? 'staff' : 'manager')
        : 'staff';
  const showMargin = effectiveRole === 'admin' || effectiveRole === 'manager';

  const { data, isLoading, error } = useQuery({
    queryKey: ['dashboardData'],
    queryFn: () => api.get('/reports/dashboard'),
    enabled: !!user && user.role !== 'superadmin',
  });

  if (user?.role === 'superadmin') {
    return <Navigate to="/admin" replace />;
  }

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center text-sm text-gray-500">
        Loading workspace...
      </div>
    );
  }
  if (error) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
        Failed to load dashboard. Please refresh to try again.
      </div>
    );
  }

  const summary = data?.data?.today || {};
  const alerts = data?.data?.alerts || {};
  const stockHealth = data?.data?.stockHealth || {};
  const recentSales = data?.data?.recentSales || [];

  const expiredCount = alerts.expiry?.expired || 0;
  const soon30Count = alerts.expiry?.days30 || 0;
  const totalUrgentExpiry = expiredCount + soon30Count;
  const lowStockCount = alerts.lowStock || 0;
  const isAlertVisible = showAlerts && (totalUrgentExpiry > 0 || lowStockCount > 0);
  const revenueChange = summary.revenueChange || 0;
  const marginPct = summary.revenue ? Math.round(((summary.profit || 0) / summary.revenue) * 100) : 0;

  const healthData = [
    { name: 'Normal', value: stockHealth.normal || 0, color: '#10B981' },
    { name: 'High', value: stockHealth.high || 0, color: '#3B82F6' },
    { name: 'Overstock', value: stockHealth.overstock || 0, color: '#8B5CF6' },
    { name: 'Low', value: stockHealth.low || 0, color: '#F59E0B' },
    { name: 'Critical', value: stockHealth.critical || 0, color: '#EF4444' },
    { name: 'Out', value: stockHealth.out_of_stock || 0, color: '#991B1B' },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-5 pb-10">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-gray-900">
            {t('Dashboard')}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-gray-500">
            {formatDate(new Date())}
            {user?.pharmacyId?.address ? ` · ${user.pharmacyId.address}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showMargin && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/purchases')}
                className="bg-white"
              >
                <PackagePlus size={15} className="mr-1.5 text-teal-700" />
                Intake
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/damage')}
                className="border-red-200 bg-white text-red-700 hover:bg-red-50"
              >
                <ClipboardX size={15} className="mr-1.5" />
                Write Off
              </Button>
            </>
          )}
          <Button size="sm" onClick={() => navigate('/sales')} className="shadow-sm">
            <ShoppingCart size={15} className="mr-1.5" />
            {t('New Sale')}
          </Button>
        </div>
      </div>

      {/* Compact Actionable Alert Strip */}
      {isAlertVisible && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            expiredCount > 0
              ? 'border-red-200 bg-red-50/80 text-red-900'
              : 'border-amber-200 bg-amber-50/80 text-amber-900'
          }`}
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle
              size={16}
              className={expiredCount > 0 ? 'shrink-0 text-red-600' : 'shrink-0 text-amber-600'}
            />
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
              {expiredCount > 0 && (
                <span>
                  <strong className="font-bold">{expiredCount}</strong> expired batch{expiredCount > 1 ? 'es' : ''}
                </span>
              )}
              {soon30Count > 0 && (
                <span>
                  <strong className="font-bold">{soon30Count}</strong> expiring within 30d
                </span>
              )}
              {lowStockCount > 0 && (
                <span>
                  <strong className="font-bold">{lowStockCount}</strong> low/out of stock
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/medicines?filter=expiring')}
              className="font-semibold underline underline-offset-2 hover:opacity-80"
            >
              Review
            </button>
            <button
              type="button"
              onClick={() => setShowAlerts(false)}
              className="rounded p-0.5 opacity-70 hover:opacity-100"
              aria-label="Dismiss alert"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Clean 3-Card Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label="Today's Sales"
          value={formatNPR(summary.revenue || 0)}
          accent="bg-teal-600"
          meta={
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                revenueChange >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {revenueChange >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
              {revenueChange >= 0 ? `+${revenueChange}%` : `${revenueChange}%`} vs yesterday
            </span>
          }
        />

        {showMargin ? (
          <MetricCard
            label="Net Margin"
            value={formatNPR(summary.profit || 0)}
            accent="bg-emerald-600"
            badge={
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  marginPct >= 15
                    ? 'bg-emerald-50 text-emerald-700'
                    : marginPct > 0
                      ? 'bg-amber-50 text-amber-700'
                      : 'bg-gray-100 text-gray-600'
                }`}
              >
                {marginPct}%
              </span>
            }
            meta={<span className="text-xs text-gray-500">Gross profit today</span>}
          />
        ) : (
          <MetricCard
            label="Bills Issued"
            value={summary.salesCount || 0}
            accent="bg-emerald-600"
            meta={<span className="text-xs text-gray-500">Completed today</span>}
          />
        )}

        <MetricCard
          label="Units Sold"
          value={summary.itemsSold || 0}
          accent="bg-blue-600"
          meta={
            <span className="text-xs text-gray-500">
              {summary.salesCount || 0} transaction{summary.salesCount === 1 ? '' : 's'}
            </span>
          }
        />
      </div>

      {/* Main Split: Expiring Medicines + Stock Health */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <section className="flex flex-col overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow lg:col-span-3">
          <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
            <h2 className="flex items-center gap-2 font-display text-sm font-bold text-gray-900">
              <span className={`h-2 w-2 rounded-full ${totalUrgentExpiry > 0 ? 'bg-red-500' : 'bg-emerald-500'}`} />
              Expiring Soon
            </h2>
            <button
              type="button"
              onClick={() => navigate('/medicines?filter=expiring')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
            >
              View all <ArrowRight size={13} />
            </button>
          </div>
          <div className="flex-1 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  <th className="whitespace-nowrap px-5 py-2.5">Medicine</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Batch</th>
                  <th className="whitespace-nowrap px-3 py-2.5 text-right">Qty</th>
                  <th className="whitespace-nowrap px-3 py-2.5">Expiry</th>
                  <th className="whitespace-nowrap px-3 py-2.5">{t('Status')}</th>
                  <th className="whitespace-nowrap px-5 py-2.5 text-right">{t('Action')}</th>
                </tr>
              </thead>
              <tbody>
                {!alerts.expiringBatches?.length ? (
                  <tr>
                    <td colSpan="6" className="py-10 text-center text-xs text-gray-500">
                      All active batches are healthy.
                    </td>
                  </tr>
                ) : (
                  alerts.expiringBatches.slice(0, 5).map((batch) => {
                    const status = batch.expiryStatus || { color: 'amber', label: 'Soon', urgent: false };
                    const isUrgent = Boolean(status.urgent);
                    return (
                      <tr
                        key={batch._id}
                        className={`border-b border-gray-50 transition-colors ${
                          isUrgent ? 'bg-red-50/40 hover:bg-red-50/70' : 'hover:bg-gray-50/60'
                        }`}
                      >
                        <td className="px-5 py-2.5 font-medium text-gray-900">{batch.medicineId?.name || '—'}</td>
                        <td className="px-3 py-2.5 font-mono text-xs text-gray-500">{batch.batchNumber}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{batch.quantity}</td>
                        <td className="px-3 py-2.5 text-xs text-gray-600">{formatDate(batch.expiryDate)}</td>
                        <td className="px-3 py-2.5">
                          <Badge color={status.color}>{status.label}</Badge>
                        </td>
                        <td className="px-5 py-2.5 text-right">
                          <Button
                            variant={isUrgent ? 'danger' : 'ghostTeal'}
                            size="sm"
                            onClick={() => navigate(isUrgent ? '/damage' : '/medicines?filter=expiring')}
                            className="h-7 px-2.5 text-[11px]"
                          >
                            {isUrgent ? 'Write Off' : 'View'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-col rounded-xl border border-medstore-border bg-white p-5 card-shadow lg:col-span-2">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-gray-900">Stock Health</h2>
            <button
              type="button"
              onClick={() => navigate('/medicines?filter=low')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              Low stock
            </button>
          </div>

          <div className="h-40 w-full">
            {healthData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-gray-400">
                No inventory data yet
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={healthData} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
                  <XAxis type="number" hide />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={64}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 11, fill: '#4B5563' }}
                  />
                  <Tooltip
                    cursor={{ fill: '#F3F7F7' }}
                    contentStyle={{
                      borderRadius: '8px',
                      border: '1px solid #DCE6E6',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={16}>
                    {healthData.map((entry, idx) => (
                      <Cell key={`cell-${idx}`} fill={entry.color} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="mt-3 flex-1 border-t border-gray-100 pt-3">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Needs Restock
            </h3>
            <div className="space-y-1.5">
              {!alerts.lowStockMedicines?.length ? (
                <div className="text-xs text-gray-500">No critical items right now.</div>
              ) : (
                alerts.lowStockMedicines.slice(0, 3).map((item) => {
                  const dotColor =
                    item.stockStatus?.color === 'red' ? 'bg-red-500' : 'bg-amber-500';
                  return (
                    <div
                      key={item._id}
                      className="flex items-center justify-between rounded-lg border border-gray-100 bg-gray-50/70 px-3 py-2"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={`h-2 w-2 shrink-0 rounded-full ${dotColor}`} />
                        <span className="truncate text-xs font-semibold text-gray-900">{item.name}</span>
                      </div>
                      <span className="ml-2 shrink-0 text-xs font-semibold tabular-nums text-gray-700">
                        {item.currentStock} left
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Recent Sales */}
      <section className="overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-3.5">
          <h2 className="font-display text-sm font-bold text-gray-900">Recent Sales</h2>
          <button
            type="button"
            onClick={() => navigate('/sales/history')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
          >
            View all <ArrowRight size={13} />
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                <th className="px-5 py-2.5">Invoice</th>
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Items</th>
                <th className="px-4 py-2.5 text-right">Amount</th>
                <th className="px-4 py-2.5 text-center">Payment</th>
                <th className="px-5 py-2.5 text-right">{t('Action')}</th>
              </tr>
            </thead>
            <tbody>
              {recentSales.map((sale) => (
                <tr key={sale._id} className="border-b border-gray-50 hover:bg-gray-50/60">
                  <td className="px-5 py-2.5">
                    <div className="font-mono text-xs font-semibold text-gray-900">{sale.invoiceNumber}</div>
                    {sale.customerName && (
                      <div className="text-[11px] text-gray-500">{sale.customerName}</div>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-600">
                    {dayjs(sale.saleDate).format('hh:mm A')}
                  </td>
                  <td className="px-4 py-2.5 text-xs text-gray-600 tabular-nums">
                    {sale.itemCount} {sale.itemCount === 1 ? 'item' : 'items'}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sm font-semibold tabular-nums text-gray-900">
                    {formatNPR(sale.totalAmount)}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <Badge
                      color={
                        sale.paymentMethod === 'cash'
                          ? 'green'
                          : sale.paymentMethod === 'esewa'
                            ? 'green'
                            : sale.paymentMethod === 'khalti'
                              ? 'purple'
                              : sale.paymentMethod === 'qr'
                                ? 'blue'
                                : 'gray'
                      }
                      className="px-2 py-0.5 text-[10px] uppercase tracking-wider"
                    >
                      {sale.paymentMethod}
                    </Badge>
                  </td>
                  <td className="px-5 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedSaleId(sale._id)}
                      className="text-xs font-semibold text-teal-700 hover:underline"
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
              {recentSales.length === 0 && (
                <tr>
                  <td colSpan="6" className="py-10 text-center text-xs text-gray-500">
                    No sales recorded today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <SaleDetailModal saleId={selectedSaleId} onClose={() => setSelectedSaleId(null)} />
    </div>
  );
};

function MetricCard({ label, value, badge, meta, accent }) {
  return (
    <div className="relative overflow-hidden rounded-xl border border-medstore-border bg-white p-5 card-shadow">
      <div className={`absolute left-0 right-0 top-0 h-[3px] ${accent}`} />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</span>
        {badge}
      </div>
      <div className="mt-2 font-display text-2xl font-bold tracking-tight tabular-nums text-gray-900 sm:text-[26px]">
        {value}
      </div>
      {meta && <div className="mt-2">{meta}</div>}
    </div>
  );
}

export default Dashboard;
