import React from 'react';
import { authClient } from './neon.js';
import Auth from './Auth.jsx';
import Builder from './Builder.jsx';

function Account() {
  const { data, isPending } = authClient.useSession();
  if (isPending) return <p className="card">Loading...</p>;
  if (!data?.user) return <Auth />;
  return (
    <>
      <button className="link mb-3 text-sm" onClick={() => authClient.signOut()}>Sign out</button>
      <Builder key={data.user.id} userId={data.user.id} />
    </>
  );
}

export default function App() {
  return (
    <main className="mx-auto max-w-2xl p-4">
      <h1 className="mb-4 font-display text-2xl font-extrabold">CVGenius AI</h1>
      {authClient ? <Account /> : <p className="card">Setup needed: add VITE_NEON_AUTH_URL.</p>}
    </main>
  );
}