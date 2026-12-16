import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Shield, Eye, EyeOff, Wifi, Lock, Mail, AlertCircle, ArrowRight, Users } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../store/appStore';
import { apiClient } from '../services/apiClient';
import { brgSocket } from '../utils/socket';

export const LoginPage: React.FC = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { setSession } = useAppStore();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !password) {
      setError('Official email and password are required.');
      return;
    }

    setLoading(true);
    try {
      const session = await apiClient.login(email.trim(), password);
      setSession(session.user, session.accessToken, session.refreshToken);
      brgSocket.connect(session.accessToken);
      navigate('/');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Authentication failed';
      setError(
        message.includes('Failed to fetch') || message.includes('NetworkError')
          ? 'Gateway API is offline. Start the backend server or verify VITE_GATEWAY_API_URL.'
          : message,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4 py-12 relative overflow-hidden bg-[#07111F]">
      {/* Background grid */}
      <div className="absolute inset-0 bg-cyber-grid opacity-20 pointer-events-none" />

      <div className="w-full max-w-md relative z-10">
        {/* Brand Header */}
        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="text-center mb-8"
        >
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4 bg-blue-600/20 border border-blue-400/30">
            <Shield size={32} className="text-blue-300" />
          </div>

          <h1 className="text-2xl font-extrabold text-white tracking-tight">
            {t('auth.title')}
          </h1>
          <p className="text-xs text-slate-400 mt-1.5 tracking-[0.2em] uppercase font-semibold">
            {t('auth.subtitle')} 2.0
          </p>

          <div className="mt-3 inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.04] border border-white/10">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            <span className="text-xs font-mono-data text-slate-400 tabular-nums">
              {currentTime.toLocaleTimeString('en-IN', { hour12: false })} IST
            </span>
          </div>
        </motion.div>

        {/* Login Card */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08, duration: 0.35, ease: 'easeOut' }}
          className="rounded-2xl overflow-hidden bg-[#0D1828] border border-white/10 shadow-2xl"
        >
          <div className="flex items-center justify-center gap-2 px-4 py-2.5 bg-cyan-500/10 border-b border-cyan-500/20">
            <Wifi size={12} className="text-cyan-400" />
            <span className="text-xs font-bold text-cyan-300 uppercase tracking-widest">
              {t('auth.status')} · RBAC JWT AUTH
            </span>
          </div>

          <form onSubmit={handleLogin} className="px-7 py-7 space-y-5">
            <div className="space-y-1.5">
              <label htmlFor="email" className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Mail size={11} className="text-slate-500" />
                {t('auth.email')}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-[#07111F] border border-white/12 hover:border-white/20 focus:border-blue-500/60 rounded-xl text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 px-4 py-2.5 transition-colors"
                placeholder="officer@ndma.gov.in"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="password" className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Lock size={11} className="text-slate-500" />
                {t('auth.password')}
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full bg-[#07111F] border border-white/12 hover:border-white/20 focus:border-blue-500/60 rounded-xl text-sm text-slate-100 placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500/25 px-4 py-2.5 pr-10 transition-colors"
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-start gap-2 px-3 py-2.5 rounded-xl bg-red-500/10 border border-red-500/25"
                >
                  <AlertCircle size={14} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-red-300">{error}</p>
                </motion.div>
              )}
            </AnimatePresence>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl font-semibold text-sm bg-blue-600 hover:bg-blue-500 text-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  {t('auth.login')}
                  <ArrowRight size={15} />
                </>
              )}
            </button>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-xs text-slate-600 uppercase tracking-wider font-semibold">or</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            <button
              type="button"
              onClick={() => navigate('/citizen')}
              className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-slate-300 text-sm font-medium border border-white/10 transition-colors"
            >
              <Users size={14} />
              {t('auth.citizen')}
            </button>

            {import.meta.env?.DEV && (
              <p className="text-[11px] text-slate-500 text-center leading-relaxed">
                Development Mode: authenticate with seeded operator accounts configured in{' '}
                <code className="text-slate-400">services/gateway-api</code>.
              </p>
            )}
          </form>
        </motion.div>

        <p className="text-center text-xs text-slate-600 mt-6 tracking-wide">
          National Disaster Management Authority · Government of India
        </p>
      </div>
    </div>
  );
};
