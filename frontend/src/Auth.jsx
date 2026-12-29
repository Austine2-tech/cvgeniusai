import React from 'react';
import { useState } from 'react';
import { authClient } from './neon.js';

export default function Auth() {
  const [mode, setMode] = useState('login');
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

  return (
    <form onSubmit={submit} className="card mx-auto mt-10 max-w-sm">
      <h2 className="font-display text-xl font-bold">{mode === 'login' ? 'Sign in' : 'Create account'}</h2>
      <input className="input" type="email" required placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input className="input" type="password" required minLength={8} placeholder="Password (8+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
      <button className="btn w-full" disabled={busy}>{busy ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Register'}</button>
      {message && <p role="alert" className="text-sm text-amber-300">{message}</p>}
      <button type="button" className="link text-sm" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
        {mode === 'login' ? 'New here? Create an account' : 'Have an account? Sign in'}
      </button>
    </form>
  );
}
