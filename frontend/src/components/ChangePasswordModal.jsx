import React, { useState } from 'react';
import toast from 'react-hot-toast';
import api from '@/services/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';

const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

const ChangePasswordModal = ({ isOpen, onClose }) => {
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const close = () => {
    setForm(EMPTY);
    setError('');
    onClose();
  };

  const field = (name, label, autoComplete) => (
    <Input
      type="password"
      label={label}
      autoComplete={autoComplete}
      required
      minLength={name === 'currentPassword' ? undefined : 6}
      value={form[name]}
      onChange={(e) => setForm({ ...form, [name]: e.target.value })}
    />
  );

  const submit = async (e) => {
    e.preventDefault();
    if (form.newPassword !== form.confirmPassword) {
      setError('New passwords do not match');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await api.put('/auth/change-password', {
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      toast.success('Password changed successfully');
      close();
    } catch (err) {
      setError(err.message || 'Could not change password');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={close} title="Change Password" maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-4">
        {field('currentPassword', 'Current password', 'current-password')}
        {field('newPassword', 'New password (at least 6 characters)', 'new-password')}
        {field('confirmPassword', 'Confirm new password', 'new-password')}
        {error && <p role="alert" className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end space-x-3 pt-2">
          <Button type="button" variant="outline" onClick={close}>Cancel</Button>
          <Button type="submit" isLoading={saving}>Update Password</Button>
        </div>
      </form>
    </Modal>
  );
};

export default ChangePasswordModal;
