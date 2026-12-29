import React, { useState } from 'react';
import { authClient } from './neon.js';

export default function Auth({ initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setMessage('');
    try {
      const { error } = mode === 'login'
        ? await authClient.signIn.email({ email, password })
        : await authClient.signUp.email({ email, password, name: email.split('@')[0] });
      if (error) setMessage(error.message || 'Sign-in failed.');
    } catch (err) {
      setMessage(err.message || 'Could not reach the sign-in service.');
    }
    setBusy(false);
  }

  const login = mode === 'login';
  return (
    <div className="wrap py-12 sm:py-20">
      <form onSubmit={submit} className="card mx-auto max-w-md space-y-4 sm:p-8">
        <div>
          <h1 className="text-2xl font-bold">{login ? 'Welcome back' : 'Create your account'}</h1>
          <p className="mt-1 text-sm text-slate-400">{login ? 'Sign in to continue your CV.' : 'It takes less than a minute.'}</p>
        </div>
        <label className="label">Email
          <input className="input" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="label">Password
          <input className="input" type="password" autoComplete={login ? 'current-password' : 'new-password'} required minLength={8} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {message && <p role="alert" className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300">{message}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait...' : login ? 'Sign in' : 'Create account'}</button>
        <p className="text-center">
          <button type="button" className="link" onClick={() => { setMode(login ? 'register' : 'login'); setMessage(''); }}>
            {login ? 'New here? Create an account' : 'Have an account? Sign in'}
          </button>
        </p>
      </form>
    </div>
  );
}
