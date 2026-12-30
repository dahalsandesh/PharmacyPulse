import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import Modal from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import api from '@/services/api';

const FEATURE_LIST = [
  ['enableLooseDispensing', 'Loose / Cut Tablet Dispensing (e.g. 1 tab from strip)', true],
  ['enableServices', 'Clinic Services Billing (Dressing, Injection, Doctor Fee)', false],
  ['enableEstimates', 'Estimate Billing (Non-IRD Slips)', true],
  ['enableUdharo', 'Customer Udharo (Khata Ledger)', true],
  ['enableQrPayment', 'Dynamic Fonepay / NepalQR Payments', true],
  ['enableBarcodeScanner', 'Camera & USB Barcode Scanner', true],
  ['enableRolePreview', 'Admin ↔ Cashier View Switcher', true],
  ['enableWhiteLabel', 'White-Label Branding (custom app logo & colors)', false],
  ['enableAttendance', 'GPS Staff Attendance (geofence clock-in/out & schedules)', false],
  ['enableDdaRegister', 'DDA Prescription / Narcotic Register', false],
];

const PharmacyModal = ({ isOpen, onClose, pharmacy }) => {
  const isEditing = !!pharmacy;
  const queryClient = useQueryClient();
  const [features, setFeatures] = useState({});

  const { register, handleSubmit, reset, formState: { errors } } = useForm({
    defaultValues: { name: '', ownerName: '', phone: '', email: '', address: '', adminEmail: '', adminPassword: '' },
  });

  useEffect(() => {
    if (!isOpen) return;
    reset({
      name: pharmacy?.name || '',
      ownerName: pharmacy?.ownerName || '',
      phone: pharmacy?.phone || '',
      email: pharmacy?.email || '',
      address: pharmacy?.address || '',
      adminEmail: '',
      adminPassword: '',
    });
    const nextFeatures = {};
    for (const [key, , def] of FEATURE_LIST) {
      nextFeatures[key] = pharmacy?.features?.[key] !== undefined ? Boolean(pharmacy.features[key]) : def;
    }
    setFeatures(nextFeatures);
  }, [isOpen, pharmacy, reset]);

  const mutation = useMutation({
    mutationFn: (data) =>
      isEditing
        ? api.put(`/admin/pharmacies/${pharmacy._id}`, { ...data, features })
        : api.post('/admin/pharmacies', { ...data, features }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['adminPharmacies'] });
      toast.success(isEditing ? 'Pharmacy updated' : 'Pharmacy added');
      onClose();
    },
    onError: (err) => {
      toast.error(err.response?.data?.message || err.message || 'Action failed');
    },
  });

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEditing ? 'Edit Pharmacy & Modules' : 'Add Pharmacy'} maxWidth="max-w-xl">
      <form onSubmit={handleSubmit((data) => mutation.mutate(data))} className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input label="Pharmacy Name *" {...register('name', { required: 'Name is required' })} error={errors.name?.message} />
          <Input label="Owner Name *" {...register('ownerName', { required: 'Owner Name is required' })} error={errors.ownerName?.message} />
          <Input label="Phone" {...register('phone')} />
          <Input label="Email" type="email" {...register('email')} />
          <Input label="Address" className="md:col-span-2" {...register('address')} />
        </div>

        {!isEditing && (
          <div className="border-t border-gray-100 pt-3">
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-gray-500">
              Primary Owner / Admin Login (optional — creates in one step)
            </h3>
            <p className="mb-2 text-[11px] text-gray-500">
              The owner creates Managers, Pharmacists &amp; Cashiers inside their own workspace.
            </p>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <Input label="Owner Login Email" type="email" {...register('adminEmail')} placeholder="owner@pharmacy.com" />
              <Input label="Temporary Password (6+)" type="password" {...register('adminPassword')} />
            </div>
          </div>
        )}

        <div className="border-t border-gray-100 pt-3">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gray-500">
            SuperAdmin Feature Entitlements
          </h3>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {FEATURE_LIST.map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 rounded-lg border border-gray-200 p-2 text-xs cursor-pointer hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={Boolean(features[key])}
                  onChange={(e) => setFeatures((f) => ({ ...f, [key]: e.target.checked }))}
                  className="mt-0.5 h-3.5 w-3.5 accent-teal-700"
                />
                <span className="text-gray-700">{label}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end space-x-3 pt-4 mt-4 border-t border-gray-100">
          <Button type="button" variant="secondary" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {isEditing ? 'Update Pharmacy' : 'Add Pharmacy'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default PharmacyModal;
