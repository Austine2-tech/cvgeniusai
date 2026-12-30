import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { authClient } from './neon.js';
import Auth from './Auth.jsx';
import Builder from './Builder.jsx';
import Dashboard from './Dashboard.jsx';
import Templates from './Templates.jsx';
import { openSavedCv } from './cvForm.js';
import { draftKey, loadDraft } from './Builder.jsx';
import Landing from './Landing.jsx';

// Loaded only when opened: the PDF libraries are large.
const Studio = lazy(() => import('./Studio.jsx'));
const Documents = lazy(() => import('./Documents.jsx'));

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

const VIEWS = [['home', 'Dashboard'], ['cv', 'CV Builder'], ['templates', 'CV Templates'], ['studio', 'PDF Studio'], ['documents', 'My Documents']];
const fromHash = () => VIEWS.find(([k]) => `#${k}` === window.location.hash)?.[0] || 'home';

function Workspace({ user }) {
  const [view, setView] = useState(fromHash);
  const [documentId, setDocumentId] = useState(null);
  const [visit, setVisit] = useState(0);
  const [error, setError] = useState('');
  const dirty = useRef(false);

  const leave = () => !dirty.current || window.confirm('You have unsaved PDF changes. Leave anyway?');
  const show = (next, id = null) => {
    dirty.current = false;
    setView(next); setDocumentId(id); setVisit((n) => n + 1);
    if (fromHash() !== next) window.history.pushState(null, '', `#${next}`);
    window.scrollTo(0, 0);
  };
  const go = async (next, id) => {
    if (!leave()) return;
    setError('');
    try { if (next === 'cv' && id) await openSavedCv(user, id); } catch (e) { setError(e.message); return; }
    show(next, id);
  };
  useEffect(() => {
    const back = () => { if (leave()) show(fromHash()); else window.history.forward(); };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);

  const useTemplate = (template) => {
    try { localStorage.setItem(draftKey(user), JSON.stringify({ ...loadDraft(draftKey(user)), template })); } catch { /* storage blocked */ }
    go('cv');
  };

  return (
    <>
      <nav aria-label="Sections" className="wrap flex gap-5 overflow-x-auto border-b border-white/10 pt-3">
        {VIEWS.map(([key, label]) => (
          <button key={key} type="button" aria-current={view === key ? 'page' : undefined} onClick={() => key !== view && go(key)}
            className={`whitespace-nowrap border-b-2 pb-2 text-sm font-semibold transition ${view === key ? 'border-brand-cyan text-white' : 'border-transparent text-slate-400 hover:text-white'}`}>
            {label}
          </button>
        ))}
      </nav>
      {error && <p role="alert" className="wrap pt-3 text-sm text-rose-300">{error}</p>}
      <div key={`${view}-${visit}`} className="animate-rise">
        <Suspense fallback={<p className="wrap py-10 text-slate-400">Loading...</p>}>
          {view === 'home' && <Dashboard user={user} go={go} />}
          {view === 'cv' && <Builder user={user} />}
          {view === 'templates' && <Templates use={useTemplate} />}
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
      <Shell actions={<>
        <span className="hidden text-sm text-slate-400 sm:block">{data.user.email}</span>
        <button className="btn-ghost" onClick={async () => { await authClient.signOut(); setScreen(null); }}>Sign out</button>
      </>}>
        <Workspace key={data.user.id} user={data.user} />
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
