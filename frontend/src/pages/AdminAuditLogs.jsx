import React, { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Globe, Monitor, Search, ShieldCheck, Smartphone } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { formatDateTime } from '@/utils/formatters';
import { Badge } from '@/components/ui/Badge';

const CATEGORY_COLORS = {
  auth: 'blue',
  impersonation: 'amber',
  pharmacy: 'teal',
  user: 'purple',
  tenant_action: 'gray',
};

const formatLocation = (loc = {}) => {
  const parts = [loc.city, loc.region, loc.country].filter(Boolean);
  return parts.length ? parts.join(', ') : '—';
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
    <div className="space-y-5 pb-12">
      <div>
        <h1 className="flex items-center text-2xl font-bold text-gray-900">
          <ShieldCheck className="mr-2.5 text-medstore-teal" />
          Platform Audit Logs
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          SuperAdmin-only security trail — IP, device, OS, browser, approximate location, and support impersonation actions (never visible to tenants).
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search action, email, IP, details..."
            className="w-full rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-teal-600 focus:outline-none"
          />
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
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                category === value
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
                <th className="px-4 py-3">Event</th>
                <th className="px-4 py-3">Actor / Target</th>
                <th className="px-4 py-3">IP & Location</th>
                <th className="px-4 py-3">Device / OS</th>
                <th className="px-4 py-3">Details</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">Loading audit logs...</td></tr>
              ) : logs.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-gray-400">No audit logs found.</td></tr>
              ) : (
                logs.map((log) => (
                  <tr key={log._id} className="border-b border-gray-50 align-top">
                    <td className="px-4 py-3 whitespace-nowrap text-gray-600">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        <Badge color={log.status === 'failed' ? 'red' : (CATEGORY_COLORS[log.category] || 'gray')}>
                          {log.category}
                        </Badge>
                      </div>
                      <div className="mt-1 font-semibold text-gray-900">{log.action}</div>
                    </td>
                    <td className="px-4 py-3 text-gray-700">
                      <div>{log.actorEmail || log.actorName || '—'}</div>
                      {(log.targetPharmacyName || log.targetPharmacyId?.name || log.targetEmail) && (
                        <div className="mt-0.5 text-[11px] text-gray-500">
                          → {log.targetEmail || ''} {log.targetPharmacyName || log.targetPharmacyId?.name ? `(${log.targetPharmacyName || log.targetPharmacyId?.name})` : ''}
                        </div>
                      )}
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
