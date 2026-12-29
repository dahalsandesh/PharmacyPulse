import { t } from '@/utils/i18n';
import React, { useEffect, useRef, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate, Navigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Lock, Mail } from 'lucide-react';
import { BrandName } from '@/components/ui/BrandName';
import api from '@/services/api';
import { useAuthStore } from '@/stores/authStore';
import { Button } from '@/components/ui/Button';
import OperatorLoginModal from '@/components/auth/OperatorLoginModal';

const Login = () => {
  const navigate = useNavigate();
  const { user, token, setAuth } = useAuthStore();
  const [isLoading, setIsLoading] = useState(false);
  const [formError, setFormError] = useState('');
  const [showOperatorModal, setShowOperatorModal] = useState(false);
  const tapTimestampsRef = useRef([]);
  const { register, handleSubmit, formState: { errors } } = useForm();

  // Hidden shortcut: Ctrl + Shift + Alt + A opens operator sign-in modal
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.ctrlKey && e.shiftKey && e.altKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setShowOperatorModal(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Hidden trigger: 5 rapid clicks/taps on the logo within 2.5 seconds
  const handleLogoTap = () => {
    const now = Date.now();
    const recent = tapTimestampsRef.current.filter((ts) => now - ts < 2500);
    recent.push(now);
    tapTimestampsRef.current = recent;
    if (recent.length >= 5) {
      tapTimestampsRef.current = [];
      setShowOperatorModal(true);
    }
  };

  const onSubmit = async (data) => {
    try {
      setIsLoading(true);
      setFormError('');
      const res = await api.post('/auth/login', {
        email: String(data.email || '').trim(),
        password: data.password,
      });
      setAuth(res.data.user, res.data.token);
      toast.success('Login successful');
      navigate('/');
    } catch (err) {
      const msg = err.message || 'Login failed';
      setFormError(msg);
      toast.error(msg);
    } finally {
      setIsLoading(false);
    }
  };

  if (token && user && !showOperatorModal) {
    return <Navigate to={user.role === 'superadmin' ? '/admin' : '/'} replace />;
  }

  return (
    <div className="min-h-[100dvh] bg-medstore-bg grid content-center lg:content-stretch lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-center gap-8 bg-medstore-sidebar text-white p-16">
        <svg viewBox="0 0 400 80" className="w-full max-w-md text-teal-400" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
          <path d="M0 45H130L148 20L170 72L194 6L214 45H400" />
        </svg>
        <p className="text-4xl font-semibold leading-tight max-w-md">Stock, sales and expiry dates in one place.</p>
      </div>
      <div className="flex flex-col justify-center px-4 py-10">
        <div className="sm:mx-auto sm:w-full sm:max-w-md">
          <div className="flex justify-center mb-6">
            <img
              src="/logo.svg"
              alt="स्वास्थ्यSync Logo"
              onClick={handleLogoTap}
              draggable={false}
              className="w-16 h-16 select-none"
            />
          </div>
          <h2 className="text-center text-3xl font-bold tracking-tight text-[#1A1D23]">
            <BrandName name="स्वास्थ्यSync" accent="text-medstore-teal" />
          </h2>
          <p className="mt-2 text-center text-sm text-[#6B7280]">
            Modern Pharmacy Management System
          </p>
        </div>

        <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-4 card-shadow rounded-2xl sm:px-10 border border-medstore-border">
            {formError && (
              <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {formError}
              </div>
            )}
            <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('Email address')}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Mail size={18} className="text-gray-400" />
                  </div>
                  <input
                    type="email"
                    className={`pl-10 block w-full rounded-md border text-sm px-3 py-2 outline-none transition-colors
                      ${errors.email ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500' : 'border-medstore-border focus:border-medstore-teal focus:ring-1 focus:ring-medstore-teal'}`}
                    placeholder="you@example.com"
                    {...register('email', { required: 'Email is required' })}
                  />
                </div>
                {errors.email && <p className="mt-1 text-xs text-red-500">{errors.email.message}</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">{t('Password')}</label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Lock size={18} className="text-gray-400" />
                  </div>
                  <input
                    type="password"
                    className={`pl-10 block w-full rounded-md border text-sm px-3 py-2 outline-none transition-colors
                      ${errors.password ? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500' : 'border-medstore-border focus:border-medstore-teal focus:ring-1 focus:ring-medstore-teal'}`}
                    placeholder="••••••••"
                    {...register('password', { required: 'Password is required' })}
                  />
                </div>
                {errors.password && <p className="mt-1 text-xs text-red-500">{errors.password.message}</p>}
              </div>

              <div>
                <Button type="submit" fullWidth isLoading={isLoading} className="h-11">
                  {t('Sign in')}
                </Button>
              </div>
            </form>
          </div>
        </div>
      </div>

      <OperatorLoginModal isOpen={showOperatorModal} onClose={() => setShowOperatorModal(false)} />
    </div>
  );
};

export default Login;
