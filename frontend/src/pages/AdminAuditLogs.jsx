import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Globe, Monitor, Search, ShieldCheck, Smartphone } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { formatDateTime } from '@/utils/formatters';

const formatLocation = (loc = {}) =>
  [loc.city, loc.region, loc.country].filter(Boolean).join(', ') || '—';

const getRowStyle = (log) => {
  if (log.status === 'failed') return 'bg-red-50/60 hover:bg-red-50';
  if (log.category === 'impersonation' || log.category === 'tenant_action') return 'bg-amber-50/60 hover:bg-amber-50';
  return 'bg-emerald-50/20 hover:bg-gray-50';
};

const getDotColor = (log) => {
  if (log.status === 'failed') return 'bg-red-500';
  if (log.category === 'impersonation' || log.category === 'tenant_action') return 'bg-amber-500';
  return 'bg-emerald-500';
};

export default function AdminAuditLogs() {
  const { user } = useAuthStore();
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');

  const enabled = user?.role === 'superadmin';
  const { data, isLoading } = useQuery({
    queryKey: ['adminAuditLogs', category, search],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '100' });
      if (category) params.set('category', category);
      if (search.trim()) params.set('search', search.trim());
      return api.get(`/admin/audit-logs?${params.toString()}`);
    },
    enabled,
  });

  if (!enabled) return <Navigate to="/" replace />;

  const logs = data?.data || [];

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center text-xl font-bold text-gray-900">
          <ShieldCheck className="mr-2 text-medstore-teal" size={22} />
          Platform Audit Logs
        </h1>
        <div className="relative w-full sm:w-64">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, email, IP..."
            className="w-full rounded-lg border border-gray-200 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          ['', 'All'],
          ['auth', 'Auth'],
          ['impersonation', 'Impersonation'],
          ['tenant_action', 'Support Actions'],
          ['pharmacy', 'Pharmacies'],
          ['user', 'Users'],
        ].map(([value, label]) => (
          <button
            key={label}
            type="button"
            onClick={() => setCategory(value)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              category === value
                ? 'bg-teal-700 text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-medstore-border bg-white card-shadow">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-gray-100 text-[11px] font-semibold uppercase text-gray-500">
                <th className="px-4 py-2.5">Time</th>
                <th className="px-4 py-2.5">Event</th>
                <th className="px-4 py-2.5">Actor / Target</th>
                <th className="px-4 py-2.5">IP / Location</th>
                <th className="px-4 py-2.5">Device / OS</th>
                <th className="px-4 py-2.5">Details</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">Loading...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">No logs found.</td></tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className={`border-b border-gray-100/70 align-top transition ${getRowStyle(log)}`}>
                    <td className="px-4 py-2.5 whitespace-nowrap text-gray-600">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap font-semibold text-gray-900">
                      <span className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${getDotColor(log)}`} />
                        {log.action}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-gray-700">
                      <div>{log.actorEmail || log.actorName || '—'}</div>
                      {(log.targetPharmacyName || log.targetPharmacyId?.name || log.targetEmail) && (
                        <div className="text-[11px] text-gray-500">
                          → {log.targetEmail || ''} {log.targetPharmacyName || log.targetPharmacyId?.name ? `(${log.targetPharmacyName || log.targetPharmacyId?.name})` : ''}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap">
                      <span className="font-mono text-gray-800">{log.ip || '—'}</span>
                      {formatLocation(log.location) !== '—' && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 text-[11px] text-gray-500">
                          <Globe size={10} /> {formatLocation(log.location)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-gray-600">
                      <span className="inline-flex items-center gap-1">
                        {log.device?.deviceType === 'mobile' ? <Smartphone size={11} /> : <Monitor size={11} />}
                        {log.device?.browser || 'Unknown'} · {log.device?.os || 'Unknown'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 max-w-xs text-gray-600 break-words">{log.details || '—'}</td>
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
