import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Lock, Mail, Shield, X } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';

/**
 * Discreet operator sign-in modal triggered from /login via 5 rapid logo taps
 * or Ctrl+Shift+Alt+A. Real protection is enforced server-side (rate limit,
 * role check, bcrypt, and PlatformAuditLog with IP/device/location).
 */
export default function OperatorLoginModal({ isOpen, onClose }) {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const { register, handleSubmit, reset, formState: { errors } } = useForm();

  if (!isOpen) return null;

  const closeAndReset = () => {
    setFormError('');
    reset();
    onClose();
  };

  const onSubmit = async (data) => {
    try {
      setIsLoading(true);
      setFormError('');
      const res = await api.post('/auth/console-login', {
        email: String(data.email || '').trim(),
        password: data.password,
      });
      setAuth(res.data.user, res.data.token);
      toast.success('Console signed in');
      closeAndReset();
      navigate('/admin', { replace: true });
    } catch (err) {
      const msg = err.message || 'Invalid credentials';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
      <div className="relative w-full max-w-sm rounded-2xl border border-teal-900/70 bg-[#0F2A2F] p-7 shadow-2xl">
        <button
          type="button"
          onClick={closeAndReset}
          aria-label="Close"
          className="absolute right-3 top-3 rounded-lg p-1.5 text-teal-200/60 hover:bg-white/10 hover:text-white"
        >
          <X size={16} />
        </button>

        <div className="mb-5 flex flex-col items-center text-center">
          <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-xl bg-teal-500/20 text-teal-400">
            <Shield size={22} />
          </div>
          <h2 className="text-base font-semibold text-white">Operator Access</h2>
          <p className="mt-0.5 text-[11px] text-teal-200/60">Restricted platform login</p>
        </div>

        {formError && (
          <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs text-rose-200">
            {formError}
          </div>
        )}

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          <div>
            <label className="mb-1 block text-xs font-medium text-teal-100/80">Email</label>
            <div className="relative">
              <Mail size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-300/50" />
              <input
                type="email"
                autoFocus
                autoComplete="username"
                className="w-full rounded-lg border border-teal-800/80 bg-[#09181B] py-2.5 pl-9 pr-3 text-sm text-white placeholder-teal-200/30 outline-none focus:border-teal-500"
                placeholder="operator@domain.com"
                {...register('email', { required: 'Email is required' })}
              />
            </div>
            {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-teal-100/80">Password</label>
            <div className="relative">
              <Lock size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-300/50" />
              <input
                type="password"
                autoComplete="current-password"
                className="w-full rounded-lg border border-teal-800/80 bg-[#09181B] py-2.5 pl-9 pr-3 text-sm text-white placeholder-teal-200/30 outline-none focus:border-teal-500"
                placeholder="••••••••"
                {...register('password', { required: 'Password is required' })}
              />
            </div>
            {errors.password && <p className="mt-1 text-xs text-rose-400">{errors.password.message}</p>}
          </div>

          <Button type="submit" fullWidth isLoading={isLoading} className="h-10 mt-1">
            Sign in
          </Button>
        </form>
      </div>
    </div>
  );
}
