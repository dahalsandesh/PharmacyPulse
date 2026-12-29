import { t } from '@/utils/i18n';
import React from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';

const AdminDashboard = () => {
  const { user } = useAuthStore();
  const enabled = user?.role === 'superadmin';
  const pharmacies = useQuery({ queryKey: ['adminPharmacies'], queryFn: () => api.get('/admin/pharmacies'), enabled });
  const users = useQuery({ queryKey: ['users'], queryFn: () => api.get('/admin/users'), enabled });
  if (!enabled) return <Navigate to="/" replace />;

  const p = pharmacies.data?.data;
  const u = users.data?.data;
  const stats = [
    ['Pharmacies', p?.length, '/admin/pharmacies'],
    ['Active pharmacies', p?.filter((x) => x.isActive && x.subscription?.isActive).length, '/admin/pharmacies'],
    ['Users', u?.length, '/admin/users'],
    ['Active users', u?.filter((x) => x.isActive).length, '/admin/users'],
  ];
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t('Dashboard')}</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map(([label, value, to]) => (
          <Link key={label} to={to} className="bg-white rounded-2xl card-shadow p-5">
            <p className="text-sm">{label}</p>
            <p className="text-3xl font-bold">{value ?? '-'}</p>
          </Link>
        ))}
      </div>
    </div>
  );
};

export default AdminDashboard;
