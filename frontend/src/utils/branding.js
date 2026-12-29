import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { DEFAULT_ESTIMATE_DISCLAIMER } from '@/utils/billing';

export const DEFAULT_BILLING_SETTINGS = {
  vatEnabled: false,
  currency: 'NPR',
  estimateDisclaimer: DEFAULT_ESTIMATE_DISCLAIMER,
  receiptFooter: 'Thank you for visiting! Get well soon.',
  qrProviderLabel: 'Fonepay / NepalQR',
  qrMerchantCode: '',
  bankAccountName: '',
  bankAccountNumber: '',
  qrAutoFillRemarks: true,
  useBsDates: true,
  allowPriceOverride: false,
};

export const DEFAULTS = {
  appName: 'स्वास्थ्यSync',
  logo: '/logo.svg',
  primary: '#0D9488',
  sidebar: '#0C2F33',
  address: '',
  phone: '',
  pan: '',
  billingSettings: DEFAULT_BILLING_SETTINGS,
};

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
  const id = user?.pharmacyId?._id || user?.pharmacyId;
  const { data } = useQuery({
    queryKey: ['branding', id],
    queryFn: () => api.get('/branding'),
    enabled: !!id,
  });
  const raw = data?.data || {};
  const saved = Object.fromEntries(
    Object.entries(raw).filter(([k, v]) => k !== 'billingSettings' && v),
  );
  const billingSettings = {
    ...DEFAULT_BILLING_SETTINGS,
    ...(raw.billingSettings || {}),
  };
  const brand = { ...DEFAULTS, ...saved, billingSettings };
  useEffect(() => applyBranding(brand), [brand.appName, brand.primary, brand.sidebar]);
  return brand;
}
