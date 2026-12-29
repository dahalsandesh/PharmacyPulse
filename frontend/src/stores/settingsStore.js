import { create } from 'zustand';

const hasStorage = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export const useSettingsStore = create((set) => ({
  dateSystem: hasStorage ? window.localStorage.getItem('medstore_date_system') || 'AD' : 'AD',
  setDateSystem: (system) => {
    if (hasStorage) window.localStorage.setItem('medstore_date_system', system);
    set({ dateSystem: system });
  },
  // Pure UI preview toggle so admins/managers can experience lower-role views
  viewAsRole: hasStorage ? window.localStorage.getItem('medstore_view_as_role') || 'admin' : 'admin',
  setViewAsRole: (role) => {
    const safeRole = ['admin', 'manager', 'staff'].includes(role) ? role : 'admin';
    if (hasStorage) window.localStorage.setItem('medstore_view_as_role', safeRole);
    set({ viewAsRole: safeRole });
  },
}));
