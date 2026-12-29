import React, { useState } from 'react';
import { authClient } from './neon.js';
import Auth from './Auth.jsx';
import Builder from './Builder.jsx';
import Landing from './Landing.jsx';

function Shell({ actions, children }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-10 border-b border-white/10 bg-navy-950/90 backdrop-blur">
        <div className="wrap flex h-16 items-center justify-between gap-3">
          <span className="flex items-center gap-2 font-display text-lg font-extrabold text-white">
            <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-gradient text-sm">CV</span>
            CVGenius AI
          </span>
          <div className="flex items-center gap-2">{actions}</div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-white/10 py-6 text-center text-sm text-slate-500">CVGenius AI. Read your CV carefully before you send it.</footer>
    </div>
  );
}

function Account() {
  const { data, isPending } = authClient.useSession();
  const [screen, setScreen] = useState(null); // null = landing, or 'login' / 'register'

  if (isPending) return <Shell><p className="wrap py-20 text-center text-slate-400">Loading...</p></Shell>;

  if (data?.user) {
    return (
      <Shell actions={<>
        <span className="hidden text-sm text-slate-400 sm:block">{data.user.email}</span>
        <button className="btn-ghost" onClick={async () => { await authClient.signOut(); setScreen(null); }}>Sign out</button>
      </>}>
        <Builder key={data.user.id} user={data.user} />
      </Shell>
    );
  }

  return (
    <Shell actions={<>
      {screen && <button className="btn-ghost" onClick={() => setScreen(null)}>Home</button>}
      {!screen && <button className="btn-ghost" onClick={() => setScreen('login')}>Sign in</button>}
    </>}>
      {screen ? <Auth key={screen} initialMode={screen} /> : <Landing onStart={() => setScreen('register')} onSignIn={() => setScreen('login')} />}
    </Shell>
  );
}

export default function App() {
  if (!authClient) {
    return <Shell><p className="card mx-auto mt-10 max-w-md">Setup needed: add VITE_NEON_AUTH_URL to frontend/.env.</p></Shell>;
  }
  return <Account />;
}
