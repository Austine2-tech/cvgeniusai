import React, { useState } from 'react';
import { authClient } from './neon.js';

const TITLES = {
  login: ['Welcome back', 'Sign in to continue to your documents.', 'Sign in'],
  register: ['Create your account', 'It takes less than a minute.', 'Create account'],
  verify: ['Check your email', 'Enter the code we sent to confirm your address.', 'Confirm email'],
  forgot: ['Reset your password', 'We will email you a code.', 'Send code'],
  reset: ['Choose a new password', 'If an account exists for that email, a code is on its way.', 'Change password'],
};

export default function Auth({ initialMode = 'login' }) {
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const go = (next, note = '') => { setMode(next); setCode(''); setMessage(note); if (next !== 'verify') setPassword(''); };
  // The library either returns errors or throws them; both end up in run().
  const check = ({ data, error }) => {
    if (error) throw Object.assign(new Error(error.message || 'That did not work.'), { code: error.code });
    return data;
  };
  const sendCode = async () => check(await authClient.emailOtp.sendVerificationOtp({ email, type: 'email-verification' }));

  const actions = {
    async login() {
      try { check(await authClient.signIn.email({ email, password })); } catch (err) {
        // The auth library may report this as "not verified" or "not confirmed".
        if (!/not[ _](verified|confirmed)/i.test(`${err.code} ${err.message}`)) throw err;
        await sendCode();
        go('verify');
      }
    },
    async register() {
      const data = check(await authClient.signUp.email({ email, password, name: email.split('@')[0] }));
      // With verification required there is no session until the code is entered.
      if (data?.user && !data.user.emailVerified && !data.token && !data.session) go('verify');
    },
    async verify() {
      check(await authClient.emailOtp.verifyEmail({ email, otp: code.trim() }));
      const { data } = await authClient.getSession();
      if (!data?.session) go('login', 'Email confirmed. Sign in to continue.');
    },
    async forgot() {
      check(await authClient.forgetPassword.emailOtp({ email }));
      go('reset');
    },
    async reset() {
      check(await authClient.emailOtp.resetPassword({ email, otp: code.trim(), password }));
      go('login', 'Password changed. Sign in with your new password.');
    },
  };

  async function run(fn) {
    setBusy(true); setMessage('');
    try { await fn(); } catch (err) { setMessage(err.message || 'Could not reach the sign-in service.'); }
    setBusy(false);
  }
  const submit = (e) => { e.preventDefault(); run(actions[mode]); };
  const resend = () => run(async () => {
    if (mode === 'verify') await sendCode(); else check(await authClient.forgetPassword.emailOtp({ email }));
    setMessage('A new code is on its way. Check your spam folder too.');
  });

  const [title, about, action] = TITLES[mode];
  const link = (label, onClick) => <button type="button" className="link" disabled={busy} onClick={onClick}>{label}</button>;
  return (
    <div className="wrap py-12 sm:py-20">
      <form onSubmit={submit} className="card mx-auto max-w-md space-y-4 sm:p-8">
        <div>
          <h1 className="text-2xl font-bold">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{about}</p>
        </div>
        {['login', 'register', 'forgot'].includes(mode) ? (
          <label className="label">Email
            <input className="input" type="email" autoComplete="email" required placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        ) : <p className="text-sm font-medium text-white">{email}</p>}
        {['verify', 'reset'].includes(mode) && (
          <label className="label">Code from the email
            <input className="input tracking-[0.4em]" inputMode="numeric" autoComplete="one-time-code" required maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
          </label>
        )}
        {['login', 'register', 'reset'].includes(mode) && (
          <label className="label">{mode === 'reset' ? 'New password' : 'Password'}
            <input className="input" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={8} placeholder="At least 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
        )}
        {message && <p role="alert" className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300">{message}</p>}
        {mode === 'register' && <p className="text-xs text-slate-400">By creating an account you agree to the <a className="underline" href="/terms.html" target="_blank" rel="noopener">Terms</a> and <a className="underline" href="/privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? 'Please wait...' : action}</button>
        <div className="flex flex-col items-center gap-2">
          {mode === 'login' && <>{link('Forgot your password?', () => go('forgot'))}{link('New here? Create an account', () => go('register'))}</>}
          {mode === 'register' && link('Have an account? Sign in', () => go('login'))}
          {['verify', 'reset'].includes(mode) && link('Send a new code', resend)}
          {['verify', 'forgot', 'reset'].includes(mode) && link('Back to sign in', () => go('login'))}
        </div>
      </form>
    </div>
  );
}
