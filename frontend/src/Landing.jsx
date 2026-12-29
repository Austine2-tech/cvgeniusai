import React from 'react';

const features = [
  ['Guided steps', 'Answer a few short sections instead of staring at a blank page.'],
  ['AI wording help', 'Tightens your summary and bullet points using only the facts you typed.'],
  ['ATS-friendly PDF', 'One clean column with standard headings that screening software can read.'],
  ['PDF tools', 'Preview, merge, split, compress or unlock PDFs without uploading them.'],
];
const steps = ['Create a free account', 'Fill in your details', 'Improve the wording', 'Download your PDF'];

export default function Landing({ onStart, onSignIn }) {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-14 lg:grid-cols-2 lg:py-24">
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-brand-cyan">CV builder</p>
          <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">A clear CV, built from your real experience</h1>
          <p className="mt-4 max-w-md text-lg text-slate-400">Fill in your story, get help with the wording and download a PDF ready to send.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button className="btn-primary" onClick={onStart}>Build my CV</button>
            <button className="btn-ghost" onClick={onSignIn}>I have an account</button>
          </div>
        </div>
        <div aria-hidden="true" className="mx-auto w-full max-w-sm rotate-2 rounded-xl bg-white p-7 shadow-2xl shadow-brand-purple/30">
          <div className="h-5 w-40 rounded bg-navy-800" />
          <div className="mt-2 h-2 w-56 rounded bg-slate-300" />
          {['w-20', 'w-24', 'w-16'].map((w) => (
            <div key={w} className="mt-6 space-y-2">
              <div className={`h-3 ${w} rounded bg-brand-blue`} />
              <div className="h-2 rounded bg-slate-200" />
              <div className="h-2 rounded bg-slate-200" />
              <div className="h-2 w-3/4 rounded bg-slate-200" />
            </div>
          ))}
        </div>
      </section>
      <section className="wrap grid gap-4 py-8 sm:grid-cols-2 lg:grid-cols-4">
        {features.map(([title, text]) => (
          <article key={title} className="card">
            <h3 className="text-lg font-bold">{title}</h3>
            <p className="mt-2 text-sm text-slate-400">{text}</p>
          </article>
        ))}
      </section>
      <section className="wrap py-12">
        <h2 className="text-2xl font-bold">How it works</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s} className="card">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-gradient text-sm font-bold text-white">{i + 1}</span>
              <p className="mt-3 font-medium">{s}</p>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
