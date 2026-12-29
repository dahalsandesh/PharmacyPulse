import React, { useState } from 'react';
import { Outlet, Navigate, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ShieldAlert, LogOut } from 'lucide-react';
import Sidebar from './Sidebar';
import TopNav from './TopNav';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { Toaster } from 'react-hot-toast';

const Layout = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { user, token, impersonator, exitImpersonation } = useAuthStore();
  const dateSystem = useSettingsStore((state) => state.dateSystem);
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => window.innerWidth >= 1024);

  if (!token || !user) {
    return <Navigate to="/login" replace />;
  }

  const handleExitSupport = () => {
    const ok = exitImpersonation();
    queryClient.clear();
    navigate(ok ? '/admin/pharmacies' : '/login', { replace: true });
  };

  return (
    <div className="flex h-[100dvh] bg-[#F7F6F3] overflow-hidden font-sans">
      <Sidebar isOpen={isSidebarOpen} setIsOpen={setIsSidebarOpen} />
      <div className="flex-1 flex flex-col overflow-hidden relative min-w-0">
        {impersonator && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-500 px-4 py-2 text-xs font-semibold text-amber-950 shadow-sm">
            <span className="flex items-center gap-1.5">
              <ShieldAlert size={15} />
              Support View: Signed in as {user.name} ({user.pharmacyId?.name || 'Pharmacy'}) — actions are audited
            </span>
            <button
              type="button"
              onClick={handleExitSupport}
              className="inline-flex items-center gap-1 rounded-md bg-amber-950 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-black"
            >
              <LogOut size={12} /> Exit to Console
            </button>
          </div>
        )}
        <TopNav toggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} isSidebarOpen={isSidebarOpen} />
        <main className="flex-1 overflow-y-auto w-full p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto" key={dateSystem}>
            <Outlet />
          </div>
        </main>
      </div>
      <Toaster position="top-right" />
    </div>
  );
};

export default Layout;
