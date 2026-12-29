import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';

export const DEFAULTS = { appName: 'स्वास्थ्यSync', logo: '/logo.svg', primary: '#0D9488', sidebar: '#0C2F33', address: '', phone: '', pan: '' };
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');

export function applyBranding(b) {
  const root = document.documentElement.style;
  root.setProperty('--brand', rgb(b.primary));
  root.setProperty('--sidebar', rgb(b.sidebar));
  document.title = b.appName;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', b.sidebar);
}

export function useBranding() {
  const { user } = useAuthStore();
  const id = user?.pharmacyId?._id;
  const { data } = useQuery({
    queryKey: ['branding', id],
    queryFn: () => api.get('/branding'),
    enabled: !!id,
  });
  const saved = Object.fromEntries(Object.entries(data?.data || {}).filter(([, v]) => v));
  const brand = { ...DEFAULTS, ...saved };
  useEffect(() => applyBranding(brand), [brand.appName, brand.primary, brand.sidebar]);
  return brand;
}
