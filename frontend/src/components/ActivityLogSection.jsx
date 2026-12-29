import { TableView } from '@/components/ui/TableView';
import { t } from '@/utils/i18n';
import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { formatDateTime } from '@/utils/formatters';

const ActivityLogSection = () => {
  const [open, setOpen] = useState(false);
  const { user } = useAuthStore();
  const allowed = user?.role === 'admin';
  const { data, isLoading, isError } = useQuery({ queryKey: ['activity'], queryFn: () => api.get('/activity'), enabled: allowed && open, staleTime: 0 });
  if (!allowed) return null;
  const rows = data?.data || [];
  return (
    <div className="bg-white border border-medstore-border rounded-xl card-shadow overflow-hidden">
      <h2>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="w-full px-5 py-4 flex items-center justify-between text-base font-semibold text-gray-900">
          {t('Activity log')}
          <ChevronDown size={18} className={`transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </h2>
      {open && (
      <div className="border-t border-gray-100 overflow-x-auto">
        <TableView>
<table className="w-full text-left text-sm">
          <thead><tr>{['When', 'Who', 'Action', 'Details'].map((h) => <th key={h} className="px-4 py-3">{t(h)}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r._id} className="border-t border-medstore-border">
                <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(r.createdAt)}</td>
                <td className="px-4 py-3">{r.userName}</td>
                <td className="px-4 py-3">{r.action}</td>
                <td className="px-4 py-3">{r.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
</TableView>
        {!rows.length && <p className="p-6 text-center text-sm">{isLoading ? 'Loading...' : isError ? 'Could not load the log. Refresh to try again.' : 'No activity recorded yet.'}</p>}
      </div>
      )}
    </div>
  );
};

export default ActivityLogSection;
