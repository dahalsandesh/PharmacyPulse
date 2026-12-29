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
  Banknote,
  Package,
  Receipt,
  CheckCircle2,
} from 'lucide-react';
import api from '@/services/api';
import { formatNPR, formatDate } from '@/utils/formatters';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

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
      <div className="space-y-5 pb-10">
        <div className="h-12 w-56 animate-pulse rounded-lg bg-gray-200/70" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-28 animate-pulse rounded-2xl bg-white card-shadow" />
          ))}
        </div>
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
          <div className="h-64 animate-pulse rounded-2xl bg-white card-shadow lg:col-span-3" />
          <div className="h-64 animate-pulse rounded-2xl bg-white card-shadow lg:col-span-2" />
        </div>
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
  const urgentDays = alerts.expiryWarningDays || 30;
  const totalUrgentExpiry = expiredCount + soon30Count;
  const lowStockCount = alerts.lowStock || 0;
  const isAlertVisible = showAlerts && (totalUrgentExpiry > 0 || lowStockCount > 0);
  const revenueChange = summary.revenueChange || 0;
  const marginPct = summary.revenue ? Math.round(((summary.profit || 0) / summary.revenue) * 100) : 0;

  const firstName = (user?.name || '').split(' ')[0];

  const healthRows = [
    { name: 'Healthy', value: stockHealth.normal || 0, bar: 'bg-emerald-500', dot: 'bg-emerald-500' },
    { name: 'High / Over', value: (stockHealth.high || 0) + (stockHealth.overstock || 0), bar: 'bg-blue-500', dot: 'bg-blue-500' },
    { name: 'Low Stock', value: stockHealth.low || 0, bar: 'bg-amber-500', dot: 'bg-amber-500' },
    { name: 'Critical', value: stockHealth.critical || 0, bar: 'bg-orange-500', dot: 'bg-orange-500' },
    { name: 'Out of Stock', value: stockHealth.out_of_stock || 0, bar: 'bg-red-500', dot: 'bg-red-500' },
  ];
  const totalTracked = healthRows.reduce((sum, r) => sum + r.value, 0);

  return (
    <div className="space-y-5 pb-10">
      {/* Executive Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-gray-900">
            {getGreeting()}{firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-gray-500">
            {formatDate(new Date())}
            {user?.pharmacyId?.name ? ` · ${user.pharmacyId.name}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {showMargin && (
            <>
              <Button variant="outline" size="sm" onClick={() => navigate('/purchases')} className="bg-white">
                <PackagePlus size={15} className="mr-1.5 text-teal-700" />
                Intake
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => navigate('/damage?open=1')}
                className="bg-white text-gray-700 hover:bg-gray-50"
              >
                <ClipboardX size={15} className="mr-1.5 text-gray-500" />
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

      {/* Actionable Alert Strip (only when attention needed) */}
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
              size={15}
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
                  <strong className="font-bold">{soon30Count}</strong> expiring in {urgentDays}d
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
              className="rounded p-0.5 opacity-60 hover:opacity-100"
              aria-label="Dismiss alert"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* 3-Card Hero Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <MetricCard
          label="Today's Sales"
          value={formatNPR(summary.revenue || 0)}
          icon={<Banknote size={18} className="text-teal-700" />}
          iconBg="bg-teal-50/80"
          meta={
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                revenueChange >= 0 ? 'text-emerald-700' : 'text-red-600'
              }`}
            >
              {revenueChange >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
              {revenueChange >= 0 ? `+${revenueChange}%` : `${revenueChange}%`} vs yesterday
            </span>
          }
        />

        {showMargin ? (
          <MetricCard
            label="Net Margin"
            value={formatNPR(summary.profit || 0)}
            icon={<TrendingUp size={18} className="text-gray-600" />}
            iconBg="bg-gray-100"
            meta={
              <span
                className={`inline-flex items-center text-[11px] font-semibold tabular-nums ${
                  marginPct >= 15
                    ? 'text-emerald-700'
                    : marginPct > 0
                      ? 'text-amber-700'
                      : 'text-gray-500'
                }`}
              >
                {marginPct}% gross margin
              </span>
            }
          />
        ) : (
          <MetricCard
            label="Bills Issued"
            value={summary.salesCount || 0}
            icon={<Receipt size={18} className="text-gray-600" />}
            iconBg="bg-gray-100"
            meta={<span className="text-xs text-gray-500">Completed today</span>}
          />
        )}

        <MetricCard
          label="Units Sold"
          value={summary.itemsSold || 0}
          icon={<Package size={18} className="text-gray-600" />}
          iconBg="bg-gray-100"
          meta={
            <span className="text-xs font-medium text-gray-500 tabular-nums">
              Across {summary.salesCount || 0} bill{summary.salesCount === 1 ? '' : 's'}
            </span>
          }
        />
      </div>

      {/* Main Command Grid: Expiring Attention + Stock Health */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <section className="flex flex-col overflow-hidden rounded-2xl border border-medstore-border bg-white card-shadow lg:col-span-3">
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
                    <td colSpan="6" className="py-12 text-center">
                      <CheckCircle2 size={24} className="mx-auto mb-2 text-emerald-500" />
                      <div className="text-xs font-medium text-gray-700">All active batches are healthy</div>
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
                          {isUrgent ? (
                            <button
                              type="button"
                              onClick={() => {
                                const medId = batch.medicineId?._id || batch.medicineId || '';
                                navigate(`/damage?medicineId=${encodeURIComponent(medId)}&batchId=${encodeURIComponent(batch._id)}`);
                              }}
                              className="inline-flex items-center rounded-md border border-red-200 bg-white px-2 py-1 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 whitespace-nowrap"
                            >
                              Write Off
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => navigate('/medicines?filter=expiring')}
                              className="inline-flex items-center rounded-md px-2 py-1 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-50"
                            >
                              View
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-col rounded-2xl border border-medstore-border bg-white p-5 card-shadow lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-gray-900">Stock Health</h2>
            <button
              type="button"
              onClick={() => navigate('/medicines?filter=low')}
              className="text-xs font-semibold text-teal-700 hover:underline"
            >
              {totalTracked} items
            </button>
          </div>

          <div className="space-y-3">
            {healthRows.map((row) => {
              const pct = totalTracked > 0 ? Math.round((row.value / totalTracked) * 100) : 0;
              return (
                <div key={row.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-2 font-medium text-gray-700">
                      <span className={`h-2 w-2 rounded-full ${row.dot}`} />
                      {row.name}
                    </span>
                    <span className="font-semibold tabular-nums text-gray-900">
                      {row.value} <span className="font-normal text-gray-400">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${row.bar}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 flex-1 border-t border-gray-100 pt-3.5">
            <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-500">
              Needs Restock
            </h3>
            <div className="space-y-1.5">
              {!alerts.lowStockMedicines?.length ? (
                <div className="text-xs text-gray-500">Stock levels look good.</div>
              ) : (
                alerts.lowStockMedicines.slice(0, 3).map((item) => {
                  const dotColor = item.stockStatus?.color === 'red' ? 'bg-red-500' : 'bg-amber-500';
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
      <section className="overflow-hidden rounded-2xl border border-medstore-border bg-white card-shadow">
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
                <th className="px-5 py-2.5">Bill No</th>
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
                  <td className="px-4 py-2.5 text-xs tabular-nums text-gray-600">
                    {sale.itemCount} {sale.itemCount === 1 ? 'item' : 'items'}
                  </td>
                  <td className="px-4 py-2.5 text-right text-sm font-semibold tabular-nums text-gray-900">
                    {formatNPR(sale.totalAmount)}
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-100 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-gray-700">
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          sale.paymentMethod === 'cash' || sale.paymentMethod === 'esewa'
                            ? 'bg-emerald-500'
                            : sale.paymentMethod === 'khalti'
                              ? 'bg-purple-500'
                              : sale.paymentMethod === 'qr'
                                ? 'bg-blue-500'
                                : 'bg-gray-400'
                        }`}
                      />
                      {sale.paymentMethod}
                    </span>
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
                  <td colSpan="6" className="py-12 text-center">
                    <Receipt size={24} className="mx-auto mb-2 text-gray-300" />
                    <div className="text-xs font-medium text-gray-600">No sales recorded yet today</div>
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

function MetricCard({ label, value, icon, iconBg, meta }) {
  return (
    <div className="rounded-2xl border border-medstore-border bg-white p-5 card-shadow transition hover:border-teal-200">
      <div className="flex items-start justify-between gap-3">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">{label}</span>
          <div className="mt-1.5 font-display text-2xl font-bold tracking-tight tabular-nums text-gray-900 sm:text-[28px]">
            {value}
          </div>
        </div>
        <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${iconBg}`}>
          {icon}
        </div>
      </div>
      {meta && <div className="mt-3">{meta}</div>}
    </div>
  );
}

export default Dashboard;
