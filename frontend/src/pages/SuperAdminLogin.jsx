import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Lock, Mail, Shield } from 'lucide-react';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';

/**
 * Discreet unlinked sign-in route (/platform-console) exclusively for platform superadmin.
 * Regular pharmacy users continue using /login, where superadmin accounts are hidden.
 */
const SuperAdminLogin = () => {
  const navigate = useNavigate();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [isLoading, setIsLoading] = useState(false);
  const { register, handleSubmit, formState: { errors } } = useForm();

  const onSubmit = async (data) => {
    try {
      setIsLoading(true);
      const res = await api.post('/auth/console-login', data);
      setAuth(res.data.user, res.data.token);
      toast.success('Console signed in');
      navigate('/admin');
    } catch (err) {
      toast.error(err.message || 'Invalid credentials');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#0B1E22] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-sm rounded-2xl border border-teal-900/60 bg-[#0F2A2F] p-8 shadow-2xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-teal-600/20 text-teal-400">
            <Shield size={24} />
          </div>
          <h1 className="text-lg font-semibold text-white">Platform Console</h1>
          <p className="mt-1 text-xs text-teal-200/60">Restricted operator access</p>
        </div>

        <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
          <div>
            <label className="mb-1 block text-xs font-medium text-teal-100/80">Email</label>
            <div className="relative">
              <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-300/50" />
              <input
                type="email"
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
              <Lock size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-teal-300/50" />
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

          <Button type="submit" fullWidth isLoading={isLoading} className="h-11 mt-2">
            Sign in
          </Button>
        </form>
      </div>
    </div>
  );
};

export default SuperAdminLogin;
