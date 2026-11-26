import { ArrowLeft, Eye, EyeOff } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { adminApi } from '../lib/api.ts';
import { ConvergenceLogo } from './ConvergenceLogo.tsx';

interface SecretariatLoginProps {
  onSuccess: (token: string, isInitialPassword: boolean) => void;
  onBackToSite: () => void;
}

export function SecretariatLogin({ onSuccess, onBackToSite }: SecretariatLoginProps) {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!password.trim()) {
      setError('Please enter the Secretariat password.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const res = await adminApi.login(password);
      onSuccess(res.token, res.isInitialPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-[#F9F8F5] px-4 py-12">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={onBackToSite}
          className="mb-6 inline-flex items-center gap-2 text-xs font-medium text-[#57534E] hover:text-[#18181B] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Return to Public Archive</span>
        </button>

        <div className="overflow-hidden rounded-2xl border border-[#E4E0D8] bg-white shadow-xs">
          {/* 4-Color Core Spectrum Top Rule */}
          <div className="grid grid-cols-4 h-1">
            <div className="bg-[#2563EB]" />
            <div className="bg-[#E11D48]" />
            <div className="bg-[#F59E0B]" />
            <div className="bg-[#16A34A]" />
          </div>

          <div className="p-8">
            <div className="flex items-center gap-3.5">
              <ConvergenceLogo size="md" variant="core" />
              <div>
                <h1 className="font-display text-2xl font-bold text-[#18181B]">
                  Secretariat Sign In
                </h1>
                <p className="text-xs text-[#57534E]">
                  Cluster 4 (Mindanao Cluster) Console
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-5">
              <div>
                <label
                  htmlFor="secretariat-password"
                  className="block text-xs font-medium text-[#44403C] mb-1.5"
                >
                  Administrator Password
                </label>
                <div className="relative">
                  <input
                    id="secretariat-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    autoComplete="current-password"
                    autoFocus
                    placeholder="Enter Secretariat password"
                    className="w-full rounded-lg border border-[#D6D0C4] bg-[#F9F8F5] py-2.5 pl-3.5 pr-10 text-sm text-[#18181B] placeholder:text-[#78716C] focus:border-[#1D4ED8] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#78716C] hover:text-[#18181B]"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors"
              >
                {submitting ? 'Verifying credentials...' : 'Sign In to Dashboard'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
