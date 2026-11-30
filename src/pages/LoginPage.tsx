import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, Shield, ArrowRight, Loader2, Sparkles } from 'lucide-react';
import supabase from '../lib/supabase';
import { signInWithGoogle } from '../lib/googleAuth';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

export default function LoginPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (isSignUp) {
        const { error: err } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName } },
        });
        if (err) throw err;
        showToast('Account created! Signing into 24SevenLibrary ERP...', 'success');
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
        showToast('Welcome back to 24SevenLibrary ERP', 'success');
      }
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setIsSignUp(false);
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
  };

  return (
    <div className="min-h-screen bg-[#080D18] relative overflow-hidden flex items-center justify-center p-4">
      {/* Subtle Executive Ambient Lighting */}
      <div className="float-orb absolute -top-36 -left-36 w-96 h-96 bg-blue-700/18 rounded-full blur-[130px]" />
      <div className="float-orb absolute -bottom-36 -right-36 w-96 h-96 bg-amber-600/12 rounded-full blur-[130px]" style={{ animationDelay: '-4s' }} />

      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-4xl grid grid-cols-1 lg:grid-cols-5 rounded-3xl border border-slate-800 bg-[#0C1322]/95 backdrop-blur-xl shadow-2xl shadow-black/60 overflow-hidden"
      >
        {/* Left Brand Showcase */}
        <div className="lg:col-span-2 p-8 bg-gradient-to-br from-[#070D1B] via-[#0D1830] to-[#130E1F] border-b lg:border-b-0 lg:border-r border-slate-800/80 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3.5">
              <div className="w-14 h-14 rounded-2xl border border-amber-500/40 bg-white overflow-hidden shrink-0 shadow-lg">
                <img src="/logo.jpg" alt="24 Seven Library Logo" className="w-full h-full object-cover" />
              </div>
              <div>
                <h1 className="text-lg font-bold text-slate-100">
                  24Seven<span className="text-amber-400">Library</span>
                </h1>
                <p className="text-[11px] uppercase tracking-widest text-slate-400 font-semibold">
                  Nest of Learning • ERP
                </p>
              </div>
            </div>

            <h2 className="text-2xl font-bold text-slate-100 mt-8 leading-snug">
              24×7 Autonomous Study Hub Operations
            </h2>
            <p className="text-xs text-slate-400 mt-3 leading-relaxed">
              Unified PostgreSQL ledger for memberships, automated payment allocations, lockers, real-time seat attendance, and multi-channel alerts.
            </p>
          </div>

          <div className="mt-8 space-y-2.5">
            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" /> Quick Role Demo Access
            </p>
            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('admin@24sevenlibrary.com', 'Admin@12345')}
                className="text-left px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-cyan-500/30 text-xs transition-colors"
              >
                <span className="font-semibold text-cyan-300">Admin Role</span>
                <span className="block text-[11px] text-slate-400">admin@24sevenlibrary.com</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('staff@24sevenlibrary.com', 'Staff@12345')}
                className="text-left px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-xs transition-colors"
              >
                <span className="font-semibold text-slate-200">Front-Desk Staff</span>
                <span className="block text-[11px] text-slate-400">staff@24sevenlibrary.com</span>
              </button>
              <button
                type="button"
                onClick={() => fillDemo('member@24sevenlibrary.com', 'Member@12345')}
                className="text-left px-3 py-2 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-red-500/30 text-xs transition-colors"
              >
                <span className="font-semibold text-red-300">Member Self-Service</span>
                <span className="block text-[11px] text-slate-400">member@24sevenlibrary.com</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Auth Form */}
        <div className="lg:col-span-3 p-8 sm:p-10 flex flex-col justify-center">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h3 className="text-xl font-bold text-slate-100">
                {isSignUp ? 'Create ERP Account' : 'Sign in to ERP Console'}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Secured by Supabase Auth & Row-Level Security
              </p>
            </div>
            <Shield className="w-6 h-6 text-cyan-400/80" />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-200">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignUp && (
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Aarav Sharma"
                  className="input-erp"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Email Address</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@24sevenlibrary.com"
                  className="input-erp pl-10"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="input-erp pl-10"
                />
              </div>
            </div>

            <button type="submit" disabled={submitting} className="btn-primary w-full py-3">
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
              {isSignUp ? 'Register & Enter ERP' : 'Sign In'}
            </button>
          </form>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-slate-800" />
            <span className="text-[11px] uppercase tracking-wider text-slate-500">or continue with</span>
            <div className="h-px flex-1 bg-slate-800" />
          </div>

          <button
            type="button"
            onClick={() => signInWithGoogle('24SevenLibrary ERP')}
            className="btn-secondary w-full py-2.5"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Sign in with Google
          </button>

          <p className="mt-6 text-center text-xs text-slate-400">
            {isSignUp ? 'Already have an operator account?' : 'Need a new account?'}{' '}
            <button
              type="button"
              onClick={() => {
                setIsSignUp(!isSignUp);
                setError('');
              }}
              className="text-cyan-400 hover:text-cyan-300 font-semibold"
            >
              {isSignUp ? 'Sign In' : 'Sign Up'}
            </button>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
