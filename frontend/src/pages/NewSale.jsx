import React, { useCallback, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { FileText } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { useSalesStore } from '@/stores/salesStore';
import { useBranding } from '@/utils/branding';
import { calculateCartTotals, validateSplitTender } from '@/utils/billing';
import { showLoadingMessage, showSuccessMessage } from '@/utils/errorHandler';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';
import PosProductGrid from '@/components/pos/PosProductGrid';
import PosCartPanel from '@/components/pos/PosCartPanel';
import ThermalSlipModal from '@/components/pos/ThermalSlipModal';
import DynamicQrModal from '@/components/pos/DynamicQrModal';
import WebCameraScannerModal from '@/components/pos/WebCameraScannerModal';
import EstimatesModal from '@/components/pos/EstimatesModal';

const NewSale = () => {
  const queryClient = useQueryClient();
  const { user } = useAuthStore();
  const brand = useBranding();
  const { cart, addToCart, removeFromCart, updateQuantity, clearCart } = useSalesStore();

  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [discountVal, setDiscountVal] = useState('');
  const [customerId, setCustomerId] = useState('');
  const [soldById, setSoldById] = useState(user?._id || '');
  const [splitCash, setSplitCash] = useState('0');
  const [splitDigital, setSplitDigital] = useState('0');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSavingEstimate, setIsSavingEstimate] = useState(false);
  const [previewBill, setPreviewBill] = useState(null);
  const [qrAmount, setQrAmount] = useState(0);
  const [showQrModal, setShowQrModal] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [showEstimatesModal, setShowEstimatesModal] = useState(false);

  const { data: medicinesData, isLoading: isLoadingMeds } = useQuery({
    queryKey: ['medicinesSearch', searchTerm, selectedCategory],
    queryFn: () => {
      const params = new URLSearchParams({ limit: '60' });
      if (searchTerm.trim()) params.set('search', searchTerm.trim());
      if (selectedCategory !== 'all' && selectedCategory !== '__services__') params.set('category', selectedCategory);
      return api.get(`/medicines?${params.toString()}`).then((res) => res.data || []);
    },
    staleTime: 30 * 1000,
  });

  const ef = brand?.effectiveFeatures || {};
  const { data: servicesData } = useQuery({
    queryKey: ['services'],
    queryFn: () => api.get('/services').then((res) => res.data || []),
    enabled: Boolean(user && ef.services),
  });

  const { data: categoriesData } = useQuery({
    queryKey: ['medicineCategories'],
    queryFn: () => api.get('/medicines/categories').then((res) => res.data || []),
  });

  const { data: staffData } = useQuery({
    queryKey: ['pharmacyUsers'],
    queryFn: () => api.get('/auth/pharmacy/users').then((res) => res.data || []),
    enabled: !!user,
  });

  const { data: customersData } = useQuery({
    queryKey: ['customers'],
    queryFn: () => api.get('/customers').then((res) => res.data || []),
    enabled: !!user,
  });

  const medicines = Array.isArray(medicinesData) ? medicinesData : [];
  const services = Array.isArray(servicesData) ? servicesData : [];
  const categories = Array.isArray(categoriesData) ? categoriesData.filter(Boolean) : [];
  const staffMembers = Array.isArray(staffData) && staffData.length > 0 ? staffData : (user ? [user] : []);
  const customers = Array.isArray(customersData) ? customersData : [];

  const vatEnabled = Boolean(brand?.billingSettings?.vatEnabled);
  const totals = useMemo(
    () => calculateCartTotals(cart, { discount: Number(discountVal) || 0, vatEnabled }),
    [cart, discountVal, vatEnabled],
  );

  const handleAddToCart = useCallback(
    (medicine) => {
      if ((medicine.currentStock || 0) <= 0) {
        toast.error('No valid (non-expired) stock available!');
        return;
      }
      addToCart({
        itemType: 'medicine',
        medicineId: medicine._id,
        medicineName: medicine.name,
        category: medicine.category,
        unit: medicine.unit || 'unit',
        packSize: medicine.packSize || 1,
        taxExempt: medicine.taxExempt,
        availableStock: medicine.currentStock,
        unitPrice: medicine.sellingPrice || 0,
        nearestExpiry: medicine.nearestExpiry,
        quantity: 1,
      });
      showSuccessMessage(`${medicine.name} added`);
    },
    [addToCart],
  );

  const handleAddService = useCallback(
    (service) => {
      addToCart({
        itemType: 'service',
        serviceId: service._id,
        medicineName: service.name,
        category: service.category,
        unit: 'service',
        packSize: 1,
        taxExempt: service.taxExempt,
        unitPrice: service.price || 0,
        quantity: 1,
      });
      showSuccessMessage(`${service.name} added`);
    },
    [addToCart],
  );

  const lookupBarcode = useCallback(
    async (rawCode) => {
      const code = String(rawCode || '').trim();
      if (!code) return;
      try {
        const res = await api.get(`/medicines/lookup?barcode=${encodeURIComponent(code)}`);
        if (!res.data?.found || !res.data?.medicine) {
          toast.error(`No medicine matches barcode ${code}`);
          return;
        }
        const med = res.data.medicine;
        const inCart = useSalesStore.getState().cart.find((i) => i.medicineId === med._id)?.quantity || 0;
        if (med.currentStock <= 0 || inCart >= med.currentStock) {
          toast.error(`Insufficient valid stock for ${med.name}`);
          return;
        }
        handleAddToCart(med);
        setSearchTerm('');
      } catch (err) {
        toast.error(err.message || 'Could not look up barcode');
      }
    },
    [handleAddToCart],
  );

  const handleScanEnter = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    lookupBarcode(searchTerm);
  };

  const handleSaveEstimate = async () => {
    if (cart.length === 0) return toast.error('Cart is empty');
    const toastId = showLoadingMessage('Saving estimate...');
    try {
      setIsSavingEstimate(true);
      const res = await api.post('/estimates', {
        items: cart.map((i) => ({
          itemType: i.itemType || 'medicine',
          medicineId: i.medicineId,
          serviceId: i.serviceId,
          quantity: i.quantity,
        })),
        discount: Number(discountVal) || 0,
        customerId: customerId || undefined,
      });
      toast.dismiss(toastId);
      const est = res.data;
      setPreviewBill({
        isEstimate: true,
        billType: 'estimate',
        estimateNumber: est.estimateNumber,
        pharmacy: user?.pharmacyId?.name || brand.appName,
        dateRaw: est.createdAt,
        customerName: est.customerName,
        items: est.items,
        subtotal: est.subtotal,
        discount: est.discount,
        taxAmount: est.taxAmount,
        vatEnabled: est.vatEnabled,
        total: est.totalAmount,
        taxDisclaimer: est.taxDisclaimer,
      });
      showSuccessMessage(`Estimate ${est.estimateNumber} saved (no stock deducted)`);
      clearCart();
      setDiscountVal('');
      queryClient.invalidateQueries({ queryKey: ['estimates'] });
    } catch (err) {
      toast.dismiss(toastId);
      toast.error(err.message || 'Failed to save estimate');
    } finally {
      setIsSavingEstimate(false);
    }
  };

  const handleCheckout = async () => {
    if (cart.length === 0) return toast.error('Cart is empty');

    if (paymentMethod === 'credit' && !customerId) {
      return toast.error('Select a customer for Udharo (credit) sales');
    }

    const parsedCash = Number(splitCash) || 0;
    const parsedDigital = Number(splitDigital) || 0;
    const splitCredit = Math.max(0, Number((totals.total - parsedCash - parsedDigital).toFixed(2)));
    if (paymentMethod === 'split') {
      const check = validateSplitTender(totals.total, {
        cashAmount: parsedCash,
        digitalAmount: parsedDigital,
        creditAmount: splitCredit,
      });
      if (!check.valid) return toast.error('Split amounts must equal bill total');
      if (splitCredit > 0 && !customerId) return toast.error('Select a customer for the Udharo split portion');
    }

    const toastId = showLoadingMessage('Completing sale...');
    try {
      setIsSubmitting(true);
      const res = await api.post('/sales', {
        items: cart.map((i) => ({
          itemType: i.itemType || 'medicine',
          medicineId: i.medicineId,
          serviceId: i.serviceId,
          quantity: i.quantity,
        })),
        paymentMethod,
        discount: Number(discountVal) || 0,
        customerId: customerId || undefined,
        soldById: soldById || user?._id,
        source: 'web_pos',
        ...(paymentMethod === 'split'
          ? { cashAmount: parsedCash, digitalAmount: parsedDigital, creditAmount: splitCredit }
          : {}),
      });
      toast.dismiss(toastId);
      const { sale, saleItems } = res.data;
      setPreviewBill({
        isEstimate: sale.billType === 'estimate',
        billType: sale.billType,
        invoice: sale.invoiceNumber,
        pharmacy: user?.pharmacyId?.name || brand.appName,
        dateRaw: sale.saleDate,
        payment: sale.paymentMethod,
        customerName: sale.customerName,
        digitalAmount: sale.digitalAmount,
        items: saleItems,
        subtotal: sale.subtotal,
        discount: sale.discount,
        taxAmount: sale.taxAmount,
        vatEnabled: sale.vatEnabled,
        total: sale.totalAmount,
        taxDisclaimer: sale.taxDisclaimer,
      });
      showSuccessMessage(`Sale ${sale.invoiceNumber} completed!`);
      clearCart();
      setDiscountVal('');
      setSplitCash('0');
      setSplitDigital('0');
      setShowQrModal(false);
      queryClient.invalidateQueries({ queryKey: ['medicinesSearch'] });
      queryClient.invalidateQueries({ queryKey: ['customers'] });
    } catch (err) {
      toast.dismiss(toastId);
      toast.error(err.message || 'Failed to complete sale');
    } finally {
      setIsSubmitting(false);
    }
  };

  useKeyboardShortcuts([
    { key: 'f1', action: () => setPaymentMethod('cash'), description: 'Cash' },
    { key: 'f2', action: () => cart.length > 0 && !isSubmitting && handleCheckout(), description: 'Complete Sale' },
    { key: 'f3', action: () => setPaymentMethod('qr'), description: 'Fonepay/QR' },
    { key: 'f4', action: () => cart.length > 0 && !isSavingEstimate && handleSaveEstimate(), description: 'Save Estimate' },
    { key: 'ctrl+/', action: () => document.getElementById('pos-search-input')?.focus(), description: 'Focus Search' },
    {
      key: 'escape',
      action: () => {
        setShowQrModal(false);
        setShowCameraModal(false);
      },
      description: 'Close Overlay',
    },
  ]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold text-gray-900">Point of Sale</h1>
          <p className="text-xs text-gray-500">
            FEFO expiry-safe billing • {vatEnabled ? 'VAT Tax Invoice Mode' : 'Estimate Slip Mode (non-IRD)'}
          </p>
        </div>
        {ef.estimates !== false && (
          <button
            type="button"
            onClick={() => setShowEstimatesModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50"
          >
            <FileText size={15} className="text-teal-700" />
            Saved Estimates
          </button>
        )}
      </div>

      <div className="flex flex-col gap-4 lg:h-[calc(100vh-11rem)] lg:flex-row">
        <PosProductGrid
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          onScanEnter={handleScanEnter}
          onOpenCamera={() => setShowCameraModal(true)}
          showCamera={ef.barcodeScanner !== false}
          showServices={Boolean(ef.services)}
          services={services}
          onAddService={handleAddService}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          categories={categories}
          medicines={medicines}
          isLoading={isLoadingMeds}
          onAddMedicine={handleAddToCart}
        />

        <PosCartPanel
          cart={cart}
          brand={brand}
          staffMembers={staffMembers}
          customers={customers}
          soldById={soldById}
          onSoldByChange={setSoldById}
          customerId={customerId}
          onCustomerChange={setCustomerId}
          discountVal={discountVal}
          onDiscountChange={setDiscountVal}
          paymentMethod={paymentMethod}
          onPaymentMethodChange={setPaymentMethod}
          splitCash={splitCash}
          onSplitCashChange={setSplitCash}
          splitDigital={splitDigital}
          onSplitDigitalChange={setSplitDigital}
          isSubmitting={isSubmitting}
          isSavingEstimate={isSavingEstimate}
          onUpdateQty={updateQuantity}
          onRemoveItem={removeFromCart}
          onClearCart={() => {
            clearCart();
            setDiscountVal('');
          }}
          onSaveEstimate={handleSaveEstimate}
          onOpenQr={(amt) => {
            setQrAmount(amt);
            setShowQrModal(true);
          }}
          onCheckout={() => {
            if (paymentMethod === 'qr') {
              setQrAmount(totals.total);
              setShowQrModal(true);
            } else {
              handleCheckout();
            }
          }}
        />
      </div>

      <ThermalSlipModal bill={previewBill} brand={brand} onClose={() => setPreviewBill(null)} />

      <DynamicQrModal
        isOpen={showQrModal}
        brand={brand}
        amountNpr={qrAmount || totals.total}
        reference={`POS-${Date.now().toString().slice(-6)}`}
        busy={isSubmitting}
        onConfirmPaid={handleCheckout}
        onClose={() => setShowQrModal(false)}
      />

      <WebCameraScannerModal
        isOpen={showCameraModal}
        onScan={lookupBarcode}
        onClose={() => setShowCameraModal(false)}
      />

      <EstimatesModal
        isOpen={showEstimatesModal}
        onClose={() => setShowEstimatesModal(false)}
        onPreviewSlip={(bill) => {
          setShowEstimatesModal(false);
          setPreviewBill(bill);
        }}
        onConverted={({ sale, saleItems }) => {
          setShowEstimatesModal(false);
          setPreviewBill({
            isEstimate: sale.billType === 'estimate',
            billType: sale.billType,
            invoice: sale.invoiceNumber,
            pharmacy: user?.pharmacyId?.name || brand.appName,
            dateRaw: sale.saleDate,
            payment: sale.paymentMethod,
            customerName: sale.customerName,
            digitalAmount: sale.digitalAmount,
            items: saleItems,
            subtotal: sale.subtotal,
            discount: sale.discount,
            taxAmount: sale.taxAmount,
            vatEnabled: sale.vatEnabled,
            total: sale.totalAmount,
            taxDisclaimer: sale.taxDisclaimer,
          });
        }}
      />
    </div>
  );
};

export default NewSale;
