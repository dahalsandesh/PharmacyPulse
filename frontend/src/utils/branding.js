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
  esewaId: '',
  esewaQrImage: '',
  khaltiId: '',
  khaltiQrImage: '',
  showQrOnBill: true,
  showPanOnBill: false,
  qrAutoFillRemarks: true,
  useBsDates: true,
  allowPriceOverride: false,
};

export const DEFAULT_FEATURES = {
  enableLooseDispensing: true,
  enableServices: false,
  enableEstimates: true,
  enableUdharo: true,
  enableQrPayment: true,
  enableBarcodeScanner: true,
  enableRolePreview: true,
};

export const DEFAULT_UI_PREFERENCES = {
  showServices: true,
  showEstimates: true,
  showUdharo: true,
  showLooseDispensing: true,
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
  features: DEFAULT_FEATURES,
  uiPreferences: DEFAULT_UI_PREFERENCES,
  effectiveFeatures: {
    looseDispensing: true,
    services: false,
    estimates: true,
    udharo: true,
    qrPayment: true,
    barcodeScanner: true,
    rolePreview: true,
  },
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
    Object.entries(raw).filter(([k, v]) => !['billingSettings', 'features', 'uiPreferences', 'effectiveFeatures'].includes(k) && v),
  );
  const billingSettings = { ...DEFAULT_BILLING_SETTINGS, ...(raw.billingSettings || {}) };
  const features = { ...DEFAULT_FEATURES, ...(raw.features || {}) };
  const uiPreferences = { ...DEFAULT_UI_PREFERENCES, ...(raw.uiPreferences || {}) };
  const effectiveFeatures = raw.effectiveFeatures || {
    looseDispensing: features.enableLooseDispensing && uiPreferences.showLooseDispensing,
    services: features.enableServices && uiPreferences.showServices,
    estimates: features.enableEstimates && uiPreferences.showEstimates,
    udharo: features.enableUdharo && uiPreferences.showUdharo,
    qrPayment: features.enableQrPayment,
    barcodeScanner: features.enableBarcodeScanner,
    rolePreview: features.enableRolePreview,
  };
  const brand = { ...DEFAULTS, ...saved, billingSettings, features, uiPreferences, effectiveFeatures };
  useEffect(() => applyBranding(brand), [brand.appName, brand.primary, brand.sidebar]);
  return brand;
}
