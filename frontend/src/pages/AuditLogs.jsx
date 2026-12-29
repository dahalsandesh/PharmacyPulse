import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, Globe, Monitor, Search, ShieldCheck, Smartphone } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { formatDateTime } from '@/utils/formatters';
import { Badge } from '@/components/ui/Badge';

const CATEGORY_COLORS = {
  delete: 'red',
  price_change: 'amber',
  auth: 'blue',
  damage: 'amber',
  return: 'purple',
  staff: 'teal',
  settings: 'teal',
  sale: 'green',
  stock: 'gray',
  other: 'gray',
};

const formatLocation = (loc = {}) => {
  const parts = [loc.city, loc.region, loc.country].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
};

export default function AuditLogs() {
  const { user } = useAuthStore();
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');

  const allowed = user?.role === 'admin';
  const { data, isLoading } = useQuery({
    queryKey: ['tenantAuditLogs', filter, search],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '100' });
      if (filter === 'high') params.set('severity', 'high');
      else if (filter === 'failed_logins') {
        params.set('category', 'auth');
        params.set('status', 'failed');
      } else if (filter !== 'all') {
        params.set('category', filter);
      }
      if (search.trim()) params.set('search', search.trim());
      return api.get(`/activity?${params.toString()}`);
    },
    enabled: allowed,
  });

  if (!allowed) return <Navigate to="/" replace />;

  const logs = data?.data || [];
  const summary = data?.summary || {};

  return (
    <div className="space-y-5 pb-12">
      <div>
        <h1 className="flex items-center text-2xl font-bold text-gray-900">
          <ShieldCheck className="mr-2.5 text-medstore-teal" />
          Audit & Security Logs
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          Monitor logins, failed sign-ins, deleted/voided records, price edits, IP addresses, devices, OS, and approximate locations.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-medstore-border bg-white p-4 card-shadow">
          <div className="text-xs font-medium text-gray-500">High-Risk Events</div>
          <div className="mt-1 text-2xl font-bold text-rose-700">{summary.highRiskCount ?? 0}</div>
        </div>
        <div className="rounded-xl border border-medstore-border bg-white p-4 card-shadow">
          <div className="text-xs font-medium text-gray-500">Deletes & Voids</div>
          <div className="mt-1 text-2xl font-bold text-red-700">{summary.deleteCount ?? 0}</div>
        </div>
        <div className="rounded-xl border border-medstore-border bg-white p-4 card-shadow">
          <div className="text-xs font-medium text-gray-500">Price Changes</div>
          <div className="mt-1 text-2xl font-bold text-amber-700">{summary.priceChangeCount ?? 0}</div>
        </div>
        <div className="rounded-xl border border-medstore-border bg-white p-4 card-shadow">
          <div className="text-xs font-medium text-gray-500">Failed Logins</div>
          <div className="mt-1 text-2xl font-bold text-blue-700">{summary.failedLoginsCount ?? 0}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search user, action, IP, medicine, reason..."
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['all', 'All'],
            ['high', 'High Risk'],
            ['delete', 'Deletes & Voids'],
            ['auth', 'Logins'],
            ['failed_logins', 'Failed Logins'],
            ['price_change', 'Price Changes'],
            ['damage', 'Damage'],
            ['return', 'Returns'],
            ['staff', 'Staff'],
          ].map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setFilter(value)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                filter === value
                  ? 'bg-teal-700 text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase text-gray-500">
                <th className="px-4 py-3">Time</th>
                <th className="px-4 py-3">Action / Risk</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">IP & Location</th>
                <th className="px-4 py-3">Device / OS</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">Loading audit logs...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">No audit records match this filter.</td></tr>
              ) : (
                logs.map((log) => (
                  <tr
                    key={log._id}
                    className={`border-b border-gray-50 align-top ${log.severity === 'high' ? 'bg-rose-50/35' : ''}`}
                  >
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge color={log.status === 'failed' ? 'red' : (CATEGORY_COLORS[log.category] || 'gray')}>
                          {(log.category || 'other').replace('_', ' ')}
                        </Badge>
                        {log.severity === 'high' && (
                          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase text-rose-700">
                            <AlertTriangle size={11} /> High
                          </span>
                        )}
                      </div>
                      <div className="mt-1 font-semibold text-gray-900">{log.action}</div>
                      {log.method && log.path && (
                        <div className="font-mono text-[10px] text-gray-400">{log.method} {log.path}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-gray-800">
                      <div className="font-semibold">{log.userName}</div>
                      <div className="text-[11px] text-gray-500">
                        {log.actorEmail || ''}{log.actorRole ? ` (${log.actorRole})` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono font-semibold text-gray-800">{log.ip || '—'}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-gray-500">
                        <Globe size={11} />
                        {formatLocation(log.location)}
                        {log.location?.source ? ` (${log.location.source})` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                      <div className="flex items-center gap-1">
                        {log.device?.deviceType === 'mobile' ? <Smartphone size={12} /> : <Monitor size={12} />}
                        <span>{log.device?.browser || 'Unknown'}</span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-gray-500">
                        {log.device?.os || 'Unknown'} • {log.device?.deviceType || 'unknown'}
                      </div>
                    </td>
                    <td className="px-4 py-3 max-w-xs text-gray-600 break-words">{log.details || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
