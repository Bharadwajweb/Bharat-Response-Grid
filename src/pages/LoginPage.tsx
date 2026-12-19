import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { mutate } from 'swr';
import { Shield } from 'lucide-react';
import { authClient } from '../utils/auth-client';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const [mode, setMode] = useState<'sign-in' | 'sign-up'>('sign-in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    try {
      if (mode === 'sign-up') {
        const result = await authClient.signUp.email({ name, email, password });
        if (result.error) {
          setMessage('Unable to create the account. That email may already be registered.');
          return;
        }
        await authClient.signOut();
        setMode('sign-in');
        setMessage('Account created. Sign in to continue.');
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setMessage('Incorrect email or password.');
          return;
        }
        const response = await fetch('/api/secure/me');
        if (!response.ok) {
          await authClient.signOut();
          setMessage(response.status === 403
            ? 'Your account is not approved for access yet. Contact an administrator.'
            : 'Unable to verify your session. Please try again.');
          return;
        }
        await mutate('/api/secure/me', await response.json(), { revalidate: false });
        navigate('/', { replace: true });
      }
    } catch {
      setMessage('Unable to continue. Check your details or contact an administrator for access.');
    } finally { setLoading(false); }
  };

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-12 text-slate-100 flex items-center justify-center">
      <section className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-7 shadow-xl">
        <div className="flex items-center gap-3 text-blue-300"><Shield size={28} aria-hidden="true" /><span className="font-bold tracking-wide">BHARAT RESPONSE GRID</span></div>
        <h1 className="mt-8 text-2xl font-bold">{mode === 'sign-in' ? 'Authority sign in' : 'Create an account'}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">Access requires an account approved for your jurisdiction. This system is not an emergency dispatch service.</p>
        <form className="mt-6 flex flex-col gap-4" onSubmit={submit}>
          {mode === 'sign-up' && <label className="flex flex-col gap-2 text-sm font-medium">Name<input required maxLength={100} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-950 p-3 text-slate-100" /></label>}
          <label className="flex flex-col gap-2 text-sm font-medium">Email<input required type="email" maxLength={254} autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-950 p-3 text-slate-100" /></label>
          <label className="flex flex-col gap-2 text-sm font-medium">Password<input required type="password" minLength={8} maxLength={128} autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="rounded-lg border border-slate-600 bg-slate-950 p-3 text-slate-100" /></label>
          {message && <p role="status" className="text-sm leading-6 text-amber-300">{message}</p>}
          <button disabled={loading} className="rounded-lg bg-blue-600 px-4 py-3 font-semibold text-white hover:bg-blue-500 disabled:opacity-60">{loading ? 'Please wait…' : mode === 'sign-in' ? 'Sign in' : 'Create account'}</button>
        </form>
        <div className="mt-6 flex flex-col gap-3 text-sm"><button className="text-left text-blue-300 hover:underline" onClick={() => { setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in'); setMessage(''); }}>{mode === 'sign-in' ? 'Create an account' : 'Already have an account? Sign in'}</button><Link className="text-slate-300 hover:underline" to="/citizen">Open public safety information</Link></div>
      </section>
    </main>
  );
};
