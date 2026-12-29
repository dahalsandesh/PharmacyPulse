import { create } from 'zustand';

const hasStorage = typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export const useSettingsStore = create((set) => ({
  dateSystem: hasStorage ? window.localStorage.getItem('medstore_date_system') || 'AD' : 'AD',
  setDateSystem: (system) => {
    if (hasStorage) window.localStorage.setItem('medstore_date_system', system);
    set({ dateSystem: system });
  },
}));
