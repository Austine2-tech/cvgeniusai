import React from 'react';

const MODULES = [
  ['studio', 'PDF Studio', 'Edit text, sign, annotate, arrange pages and convert files.', 'M4 20l4-1L19 8l-3-3L5 16z M13 8l3 3'],
  ['documents', 'My Documents', 'Open, rename, download and continue your saved work.', 'M3 6h6l2 2h10v12H3z'],
];

export default function Dashboard({ user, go }) {
  return (
    <div className="wrap py-10">
      <h1 className="animate-rise text-3xl font-extrabold sm:text-4xl">Welcome{user.name ? `, ${user.name.split(' ')[0]}` : ''}</h1>
      <p className="mt-2 text-slate-400">What would you like to work on?</p>
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        {MODULES.map(([key, name, about, icon], i) => (
          <button key={key} type="button" onClick={() => go(key)} style={{ animationDelay: `${i * 70}ms` }}
            className="card group animate-rise text-left transition duration-300 hover:-translate-y-1 hover:border-brand-purple/60 hover:shadow-brand-purple/20">
            <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-gradient transition group-hover:scale-110">
              <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="white" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={icon} /></svg>
            </span>
            <h2 className="mt-4 text-xl font-bold">{name}</h2>
            <p className="mt-1 text-sm text-slate-400">{about}</p>
            <span className="mt-3 inline-block text-sm font-semibold text-brand-cyan">Open →</span>
          </button>
        ))}
      </div>
    </div>
  );
}
