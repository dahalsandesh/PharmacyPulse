import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'react-hot-toast';
import Layout from '@/components/layout/Layout';

// Pages
import Dashboard from '@/pages/Dashboard';
import Login from '@/pages/Login';
import Medicines from '@/pages/Medicines';
import NewSale from '@/pages/NewSale';
import AdminPharmacies from '@/pages/AdminPharmacies';
import Profile from '@/pages/Profile';
import SaleHistory from '@/pages/SaleHistory';
import DamageLog from '@/pages/DamageLog';
import Reports from '@/pages/Reports';
import PurchaseHistory from '@/pages/PurchaseHistory';
import SalesReturn from '@/pages/SalesReturn';
import Records from '@/pages/Records';
import AdminDashboard from '@/pages/AdminDashboard';
import AdminAuditLogs from '@/pages/AdminAuditLogs';
import AdminAppUpdates from '@/pages/AdminAppUpdates';
import Branding from '@/pages/Branding';
import PurchaseReturn from '@/pages/PurchaseReturn';
import Customers from '@/pages/Customers';
import Services from '@/pages/Services';
import AuditLogs from '@/pages/AuditLogs';
import Attendance from '@/pages/Attendance';
import ShiftClose from '@/pages/ShiftClose';
import Prescriptions from '@/pages/Prescriptions';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Toaster position="top-right" />
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            {/* Pharmacy Staff Routes */}
            <Route path="medicines" element={<Medicines />} />
            <Route path="purchases" element={<PurchaseHistory />} />
            <Route path="sales/history" element={<SaleHistory />} />
            <Route path="sales" element={<NewSale />} />
            <Route path="sales/return" element={<SalesReturn />} />
            <Route path="purchases/return" element={<PurchaseReturn />} />
            <Route path="damage" element={<DamageLog />} />
            <Route path="reports" element={<Reports />} />
            <Route path="customers" element={<Customers />} />
            <Route path="services" element={<Services />} />
            <Route path="audit-logs" element={<AuditLogs />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="shift-close" element={<ShiftClose />} />
            <Route path="prescriptions" element={<Prescriptions />} />
            <Route path="branding" element={<Branding />} />
            <Route path="profile" element={<Profile />} />

            
            {/* SuperAdmin Routes */}
            <Route path="admin" element={<AdminDashboard />} />
            <Route path="admin/pharmacies" element={<AdminPharmacies />} />
            <Route path="admin/users" element={<Records key="users" type="users" />} />
            <Route path="admin/audit-logs" element={<AdminAuditLogs />} />
            <Route path="admin/app-updates" element={<AdminAppUpdates />} />
            <Route path="staff" element={<Records key="staff" type="staff" />} />
            <Route path="suppliers" element={<Records key="suppliers" type="suppliers" />} />
            
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
