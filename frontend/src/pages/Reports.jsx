import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { BarChart as BarChartIcon, Download, TrendingUp, TrendingDown, DollarSign } from 'lucide-react';
import { downloadCsvExport } from '@/utils/exportCsv';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import api from '@/services/api';
import { formatNPR, formatDate } from '@/utils/formatters';

const Reports = () => {
  const { user } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);
  const effectiveRole = user?.role === 'admin' ? viewAsRole : user?.role === 'manager' ? (viewAsRole === 'staff' ? 'staff' : 'manager') : 'staff';
  const [days, setDays] = useState(30);
  const allowed = ['admin', 'manager'].includes(effectiveRole);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['profit-loss-reports', days],
    queryFn: () => api.get(`/reports/profit-loss?days=${days}`),
    enabled: allowed,
  });

  if (!allowed) return <Navigate to="/" replace />;

  const summary = data?.data || {};
  const reportData = summary.dailyBreakdown || [];

  const totalRevenue = summary.totalRevenue || 0;
  const totalCost = summary.totalCOGS || 0;
  const totalProfit = summary.grossProfit || 0;
  const totalDamage = summary.damageWriteOffs || 0;

  const chartData = reportData.map((d) => ({
    name: formatDate(d.date || d.reportDate).split(',')[0],
    Revenue: Number(d.revenue || 0),
    Profit: Number(d.profit || 0),
  }));

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center font-display text-2xl font-bold text-gray-900">
          <BarChartIcon className="mr-2.5 text-teal-700" size={24} />
          Financial Reports
        </h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadCsvExport('sales')}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
          >
            <Download size={14} /> Export Sales CSV
          </button>
          <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-xs font-semibold shadow-sm">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`rounded-md px-3 py-1.5 transition ${
                days === d ? 'bg-teal-700 text-white' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {d}d
            </button>
          ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="p-10 text-center text-sm text-gray-500">Loading analytical data...</div>
      ) : isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          Could not load report data. Please refresh to try again.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <ReportCard title={`Revenue (${days}d)`} value={formatNPR(totalRevenue)} icon={<DollarSign size={18} className="text-blue-600" />} bg="bg-blue-50" />
            <ReportCard title={`Net Profit (${days}d)`} value={formatNPR(totalProfit)} icon={<TrendingUp size={18} className="text-emerald-600" />} bg="bg-emerald-50" />
            <ReportCard title="Cost of Goods Sold" value={formatNPR(totalCost)} icon={<TrendingDown size={18} className="text-amber-600" />} bg="bg-amber-50" />
            <ReportCard title="Damage Loss" value={formatNPR(totalDamage)} icon={<TrendingDown size={18} className="text-red-600" />} bg="bg-red-50" />
          </div>

          <div className="rounded-2xl border border-medstore-border bg-white p-5 card-shadow">
            <h2 className="mb-4 font-display text-sm font-bold text-gray-900">
              Revenue &amp; Profit Trends (Last {days} Days)
            </h2>
            {chartData.length === 0 ? (
              <div className="flex h-[320px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50/60 text-center">
                <BarChartIcon size={28} className="mb-2 text-gray-300" />
                <p className="text-sm font-medium text-gray-700">No sales data in the last {days} days</p>
                <p className="mt-0.5 text-xs text-gray-500">Complete a sale or select a longer range (90d) to view trends.</p>
              </div>
            ) : (
              <div className="h-[340px] w-full">
                <ResponsiveContainer width="100%" height={340}>
                  <BarChart data={chartData} margin={{ top: 10, right: 12, left: 6, bottom: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                    <XAxis
                      dataKey="name"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      dy={10}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 11, fill: '#6B7280' }}
                      tickFormatter={(v) => (v >= 1000 ? `Rs.${(v / 1000).toFixed(1)}k` : `Rs.${v}`)}
                    />
                    <Tooltip
                      cursor={{ fill: '#F9FAFB' }}
                      contentStyle={{ borderRadius: '8px', border: '1px solid #DCE6E6', fontSize: '12px' }}
                      formatter={(value) => [formatNPR(value), undefined]}
                    />
                    <Legend wrapperStyle={{ paddingTop: '16px' }} />
                    <Bar dataKey="Revenue" fill="#2563EB" radius={[4, 4, 0, 0]} maxBarSize={36} />
                    <Bar dataKey="Profit" fill="#10B981" radius={[4, 4, 0, 0]} maxBarSize={36} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

function ReportCard({ title, value, icon, bg }) {
  return (
    <div className="flex items-center gap-3.5 rounded-2xl border border-medstore-border bg-white p-5 card-shadow">
      <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${bg}`}>
        {icon}
      </div>
      <div className="min-w-0">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">{title}</div>
        <div className="mt-0.5 truncate font-display text-xl font-bold tabular-nums text-gray-900">{value}</div>
      </div>
    </div>
  );
}

export default Reports;
