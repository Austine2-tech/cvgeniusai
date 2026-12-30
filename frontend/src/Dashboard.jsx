import React from 'react';

const MODULES = [
  ['cv', 'CV Builder', 'Answer a few questions, let AI help with the wording and download a finished CV.', 'M4 4h11l5 5v11H4z M14 4v6h6 M8 13h8 M8 17h5'],
  ['templates', 'CV Templates', 'Choose a clean, screening-friendly design and apply it to your CV.', 'M4 4h7v16H4z M13 4h7v7h-7z M13 13h7v7h-7z'],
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
