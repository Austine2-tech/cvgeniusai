import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { authClient } from './neon.js';
import Auth from './Auth.jsx';
import Dashboard from './Dashboard.jsx';
import Landing from './Landing.jsx';

// Loaded only when opened: the PDF libraries are large.
const Studio = lazy(() => import('./Studio.jsx'));
const Documents = lazy(() => import('./Documents.jsx'));

function Shell({ actions, children, onBrand }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-navy-950/90 backdrop-blur">
        <div className="wrap flex min-h-16 items-center justify-between gap-2 py-2 sm:gap-3">
          <button type="button" onClick={onBrand} aria-label="GazaDev PDF home"
            className="flex min-w-0 items-center gap-2 rounded-lg font-display text-base font-extrabold text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-cyan sm:text-lg">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-brand-gradient text-sm">GD</span>
            <span className="truncate">GazaDev PDF</span>
          </button>
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        </div>
      </header>
      <main className="flex-1">{children}</main>
      <footer className="border-t border-white/10 py-6 text-center text-sm text-slate-500">
        <p>GazaDev PDF. PDF editor and converter.</p>
        {/* New tab, so unsaved PDF work is not lost. */}
        <nav aria-label="About" className="mt-2 flex justify-center gap-5">
          {['privacy', 'terms', 'contact'].map((p) => <a key={p} className="capitalize hover:text-white" href={`/${p}.html`} target="_blank" rel="noopener">{p}</a>)}
        </nav>
      </footer>
    </div>
  );
}

const VIEWS = [['home', 'Dashboard'], ['studio', 'PDF Studio'], ['documents', 'My Documents']];
const fromHash = () => VIEWS.find(([k]) => `#${k}` === window.location.hash)?.[0] || 'home';

function Workspace({ user }) {
  const [view, setView] = useState(fromHash);
  const [menuOpen, setMenuOpen] = useState(false);
  const [documentId, setDocumentId] = useState(null);
  const [visit, setVisit] = useState(0);
  const dirty = useRef(false);

  const leave = () => !dirty.current || window.confirm('You have unsaved PDF changes. Leave anyway?');
  const show = (next, id = null) => {
    dirty.current = false;
    setMenuOpen(false);
    setView(next); setDocumentId(id); setVisit((n) => n + 1);
    if (fromHash() !== next) window.history.pushState(null, '', `#${next}`);
    window.scrollTo(0, 0);
  };
  const go = (next, id) => { if (leave()) show(next, id); };
  useEffect(() => {
    const back = () => { if (leave()) show(fromHash()); else window.history.forward(); };
    window.addEventListener('popstate', back);
    window.addEventListener('hashchange', back);
    return () => {
      window.removeEventListener('popstate', back);
      window.removeEventListener('hashchange', back);
    };
  }, []);

  return (
    <>
      {/* Phone: one clear menu button instead of tabs cut off at the edge. */}
      <div className="wrap border-b border-white/10 py-3 sm:hidden">
        <button type="button" aria-expanded={menuOpen} aria-controls="workspace-menu"
          onClick={() => setMenuOpen((open) => !open)}
          className="flex min-h-11 w-full items-center justify-between rounded-full border border-white/15 bg-white/5 px-4 text-sm font-semibold text-white">
          <span>{VIEWS.find(([key]) => key === view)?.[1] || 'Menu'}</span>
          <span aria-hidden="true" className="text-lg leading-none">{menuOpen ? '×' : '☰'}</span>
        </button>
        {menuOpen && (
          <nav id="workspace-menu" aria-label="Sections" className="mt-2 grid gap-1 rounded-2xl border border-white/10 bg-navy-900 p-2 shadow-xl">
            {VIEWS.map(([key, label]) => (
              <button key={key} type="button" aria-current={view === key ? 'page' : undefined}
                onClick={() => (key === view ? setMenuOpen(false) : go(key))}
                className={`min-h-11 rounded-xl px-4 text-left text-sm font-semibold transition ${view === key ? 'bg-brand-gradient text-white' : 'text-slate-300 hover:bg-white/5 hover:text-white'}`}>
                {label}
              </button>
            ))}
          </nav>
        )}
      </div>
      <nav aria-label="Sections" className="wrap hidden gap-5 overflow-x-auto border-b border-white/10 pt-3 sm:flex">
        {VIEWS.map(([key, label]) => (
          <button key={key} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => key !== view && go(key)}
            className={`min-h-11 whitespace-nowrap border-b-2 px-1 pb-2 text-sm font-semibold transition ${view === key ? 'border-brand-cyan text-white' : 'border-transparent text-slate-400 hover:text-white'}`}>
            {label}
          </button>
        ))}
      </nav>
      <div key={`${view}-${visit}`} className="animate-rise">
        <Suspense fallback={<p className="wrap py-10 text-slate-400">Loading...</p>}>
          {view === 'home' && <Dashboard user={user} go={go} />}
          {view === 'studio' && <Studio documentId={documentId} onDirty={(d) => { dirty.current = d; }} />}
          {view === 'documents' && <Documents open={go} />}
        </Suspense>
      </div>
    </>
  );
}

function Account() {
  const { data, isPending } = authClient.useSession();
  const [screen, setScreen] = useState(null); // null = landing, or 'login' / 'register'

  // Only the first check shows "Loading": later re-checks must not wipe a half-finished sign-up or reset form.
  const checked = useRef(false);
  if (!isPending) checked.current = true;
  if (isPending && !checked.current) return <Shell><p className="wrap py-20 text-center text-slate-400">Loading...</p></Shell>;

  if (data?.user) {
    return (
      <Shell onBrand={() => { window.location.hash = 'home'; }} actions={<>
        <span className="hidden max-w-56 truncate text-sm text-slate-400 md:block">{data.user.email}</span>
        <button className="btn-ghost whitespace-nowrap px-3 sm:px-4" onClick={async () => { await authClient.signOut(); setScreen(null); }}>Sign out</button>
      </>}>
        <Workspace key={data.user.id} user={data.user} />
      </Shell>
    );
  }

  return (
    <Shell onBrand={() => setScreen(null)} actions={<>
      {screen && <button className="btn-ghost whitespace-nowrap px-3 sm:px-4" onClick={() => setScreen(null)}>Home</button>}
      {!screen && <button className="btn-ghost whitespace-nowrap px-3 sm:px-4" onClick={() => setScreen('login')}>Sign in</button>}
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
