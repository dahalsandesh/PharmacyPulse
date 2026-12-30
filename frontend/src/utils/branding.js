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
  expiryWarningDays: 30,
  expiryLookaheadDays: 90,
};

export const DEFAULT_FEATURES = {
  enableLooseDispensing: true,
  enableServices: false,
  enableEstimates: true,
  enableUdharo: true,
  enableQrPayment: true,
  enableBarcodeScanner: true,
  enableRolePreview: true,
  enableAttendance: false,
  enableDdaRegister: false,
};

export const DEFAULT_UI_PREFERENCES = {
  showServices: true,
  showEstimates: true,
  showUdharo: true,
  showLooseDispensing: true,
};

export const PLATFORM_BRAND = {
  appName: 'स्वास्थ्यSync',
  logo: '/logo.svg',
  primary: '#0D9488',
  sidebar: '#0C2F33',
};

export const DEFAULTS = {
  ...PLATFORM_BRAND,
  businessName: '',
  receiptLogo: '',
  address: '',
  phone: '',
  pan: '',
  billingSettings: DEFAULT_BILLING_SETTINGS,
  features: { ...DEFAULT_FEATURES, enableWhiteLabel: false },
  uiPreferences: DEFAULT_UI_PREFERENCES,
  effectiveFeatures: {
    looseDispensing: true,
    services: false,
    estimates: true,
    udharo: true,
    qrPayment: true,
    barcodeScanner: true,
    rolePreview: true,
    whiteLabel: false,
    attendance: false,
    ddaRegister: false,
  },
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');

export function applyBranding(b) {
  const isWhiteLabel = Boolean(b?.effectiveFeatures?.whiteLabel);
  const root = document.documentElement.style;
  root.setProperty('--brand', rgb(isWhiteLabel ? (b.primary || PLATFORM_BRAND.primary) : PLATFORM_BRAND.primary));
  root.setProperty('--sidebar', rgb(isWhiteLabel ? (b.sidebar || PLATFORM_BRAND.sidebar) : PLATFORM_BRAND.sidebar));
  document.title = isWhiteLabel ? (b.appName || PLATFORM_BRAND.appName) : PLATFORM_BRAND.appName;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isWhiteLabel ? (b.sidebar || PLATFORM_BRAND.sidebar) : PLATFORM_BRAND.sidebar);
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
  const billingSettings = { ...DEFAULT_BILLING_SETTINGS, ...(raw.billingSettings || {}) };
  const features = { ...DEFAULT_FEATURES, enableWhiteLabel: false, ...(raw.features || {}) };
  const uiPreferences = { ...DEFAULT_UI_PREFERENCES, ...(raw.uiPreferences || {}) };
  const whiteLabel = Boolean(features.enableWhiteLabel);
  const effectiveFeatures = raw.effectiveFeatures || {
    looseDispensing: features.enableLooseDispensing && uiPreferences.showLooseDispensing,
    services: features.enableServices && uiPreferences.showServices,
    estimates: features.enableEstimates && uiPreferences.showEstimates,
    udharo: features.enableUdharo && uiPreferences.showUdharo,
    qrPayment: features.enableQrPayment,
    barcodeScanner: features.enableBarcodeScanner,
    rolePreview: features.enableRolePreview,
    whiteLabel,
    attendance: Boolean(features.enableAttendance),
    ddaRegister: Boolean(features.enableDdaRegister),
  };
  // Business profile (bills/receipts/WhatsApp) is always tenant-editable;
  // platform app logo/name/colors stay locked unless SuperAdmin enables White-Label.
  const businessName = raw.appName || raw.pharmacyName || user?.pharmacyId?.name || PLATFORM_BRAND.appName;
  const receiptLogo = raw.logo || '';
  const brand = {
    ...DEFAULTS,
    address: raw.address || '',
    phone: raw.phone || '',
    pan: raw.pan || '',
    pharmacyName: raw.pharmacyName || user?.pharmacyId?.name || '',
    businessName,
    receiptLogo,
    appName: whiteLabel && raw.appName ? raw.appName : PLATFORM_BRAND.appName,
    logo: whiteLabel && raw.logo ? raw.logo : PLATFORM_BRAND.logo,
    primary: whiteLabel && raw.primary ? raw.primary : PLATFORM_BRAND.primary,
    sidebar: whiteLabel && raw.sidebar ? raw.sidebar : PLATFORM_BRAND.sidebar,
    billingSettings,
    features,
    uiPreferences,
    effectiveFeatures: { ...effectiveFeatures, whiteLabel },
  };
  useEffect(() => applyBranding(brand), [brand.appName, brand.primary, brand.sidebar, whiteLabel]);
  return brand;
}
