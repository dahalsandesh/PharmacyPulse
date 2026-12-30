import { t } from '@/utils/i18n';
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { 
  Home, 
  Pill, 
  PlusCircle, 
  Receipt,
  Smartphone,
  AlertTriangle, 
  BarChart, 
  LogOut,
  Bell,
  Users,
  Store,
  PackageSearch,
  RotateCcw,
  Undo2,
  Palette,
  ShieldCheck,
  MapPin,
  Calculator,
  FileCheck2,
} from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore } from '@/stores/settingsStore';
import { useBranding } from '@/utils/branding';
import { BrandName } from '@/components/ui/BrandName';
import api from '@/services/api';

const Sidebar = ({ isOpen, setIsOpen }) => {
  const { user, logout } = useAuthStore();
  const viewAsRole = useSettingsStore((s) => s.viewAsRole);
  const isAdmin = user?.role === 'superadmin';
  const effectiveRole =
    user?.role === 'admin'
      ? (['admin', 'manager', 'staff'].includes(viewAsRole) ? viewAsRole : 'admin')
      : user?.role === 'manager'
        ? (viewAsRole === 'staff' ? 'staff' : 'manager')
        : 'staff';
  const showAdminMenus = effectiveRole === 'admin';
  const showManagerMenus = effectiveRole === 'admin' || effectiveRole === 'manager';
  const brand = useBranding();
  const ef = brand?.effectiveFeatures || {};

  const { data: expiringData } = useQuery({
    queryKey: ['expiringCount'],
    queryFn: () => api.get('/medicines/expiring?days=30'),
    enabled: !!user && !isAdmin,
    refetchInterval: 1000 * 60 * 5, // Refetch every 5 mins
  });

  const expiringCount = expiringData?.data?.length || 0;

  const navItems = isAdmin ? [
    { name: 'Dashboard', path: '/admin', icon: Home, end: true },
    { name: 'Pharmacies', path: '/admin/pharmacies', icon: Store },
    { name: 'Users', path: '/admin/users', icon: Users },
    { name: 'Audit Logs', path: '/admin/audit-logs', icon: Receipt },
    { name: 'App Updates', path: '/admin/app-updates', icon: Smartphone },
  ] : [
    { name: 'Dashboard', path: '/', icon: Home, end: true },
    { name: 'New Sale', path: '/sales', icon: PlusCircle, end: true },
    { name: 'Sales History', path: '/sales/history', icon: Receipt },
    { name: 'Sales Return', path: '/sales/return', icon: RotateCcw },
    { name: 'Shift Close', path: '/shift-close', icon: Calculator },
    { name: 'Medicines', path: '/medicines', icon: Pill },
    ...(ef.udharo !== false ? [{ name: 'Customers (Udharo)', path: '/customers', icon: Users }] : []),
    ...(ef.attendance ? [{ name: 'Attendance', path: '/attendance', icon: MapPin }] : []),
    ...(ef.ddaRegister ? [{ name: 'DDA Register', path: '/prescriptions', icon: FileCheck2 }] : []),
    ...(showManagerMenus ? [
      { name: 'Suppliers', path: '/suppliers', icon: Store },
      { name: 'Purchases', path: '/purchases', icon: PackageSearch },
      { name: 'Purchase Return', path: '/purchases/return', icon: Undo2 },
      { name: 'Damage Log', path: '/damage', icon: AlertTriangle },
      ...(ef.services ? [{ name: 'Services', path: '/services', icon: PlusCircle }] : []),
      { name: 'Reports', path: '/reports', icon: BarChart },
    ] : []),
    ...(showAdminMenus ? [
      { name: 'Audit & Security', path: '/audit-logs', icon: ShieldCheck },
      { name: 'Team & Roles', path: '/staff', icon: Users },
      { name: 'Settings & Billing', path: '/branding', icon: Palette },
    ] : []),
  ];

  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-gray-900/50 z-20 md:hidden" 
          onClick={() => setIsOpen(false)}
        />
      )}

      <div 
        className={`
          fixed md:static inset-y-0 left-0 z-30
          ${isOpen ? 'translate-x-0 w-[240px]' : '-translate-x-full md:translate-x-0 md:w-[70px]'}
          bg-medstore-sidebar text-white flex flex-col flex-shrink-0 transition-all duration-300 ease-in-out
        `}
      >
        <div className={`p-4 flex items-center mb-4 ${isOpen ? 'justify-start space-x-3 px-5' : 'justify-center'}`}>
          <img src={brand.logo} alt={brand.appName} className="w-8 h-8 shrink-0 object-contain" />
          {isOpen && <span className="font-semibold text-lg tracking-wide truncate"><BrandName name={brand.appName} /></span>}
        </div>

        <nav className="flex-1 overflow-y-auto px-3 space-y-1 overflow-x-hidden">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.end}
              onClick={() => window.innerWidth < 768 && setIsOpen(false)}
              title={!isOpen ? item.name : undefined}
              className={({ isActive }) => `
                flex items-center rounded-xl transition-colors text-sm font-medium
                ${isOpen ? 'px-3 py-2.5' : 'justify-center p-2.5 w-10 mx-auto'}
                ${isActive 
                  ? 'bg-teal-500 text-white font-semibold' 
                  : 'text-teal-100/75 hover:bg-white/10 hover:text-white'
                }
              `}
            >
              <item.icon size={18} className={isOpen ? 'mr-3 shrink-0' : 'shrink-0'} />
              {isOpen && <span className="whitespace-nowrap">{t(item.name)}</span>}
            </NavLink>
          ))}
        </nav>

        {/* Footer Area */}
        <div className={`p-4 border-t border-white/10 space-y-4 ${isOpen ? '' : 'px-2'}`}>
          {!isAdmin && isOpen && expiringCount > 0 && (
            <div className="space-y-2 mb-4">
              <NavLink 
                to="/medicines?filter=expiring"
                className="flex items-center space-x-2 text-xs text-amber-500 bg-amber-500/10 px-2 py-1.5 rounded-md hover:bg-amber-500/20 transition-colors"
              >
                <Bell size={14} />
                <span>{expiringCount} Expiring</span>
              </NavLink>
              <div className="h-px bg-white/10 my-2" />
            </div>
          )}
          
          <div className={`flex items-center ${isOpen ? 'justify-between' : 'flex-col space-y-3'}`}>
            <div className={`flex items-center ${isOpen ? 'space-x-2' : ''}`}>
              <div title={user?.name || 'User'} className="w-8 h-8 shrink-0 rounded-full bg-teal-700 flex items-center justify-center text-sm font-medium uppercase text-white">
                {user?.name?.charAt(0) || 'U'}
              </div>
              {isOpen && (
                <div className="flex flex-col whitespace-nowrap overflow-hidden pr-2 text-left">
                  <span className="text-sm font-medium leading-none truncate">{user?.name || 'User'}</span>
                  <span className="text-xs text-teal-200/60 capitalize">{user?.role}</span>
                </div>
              )}
            </div>
            <button 
              onClick={logout}
              className="p-1.5 text-gray-400 hover:text-white hover:bg-white/10 rounded-md transition-colors shrink-0"
              title="Logout"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};

export default Sidebar;
