import React from 'react';

const features = [
  ['PDF editor', 'Change text in a PDF, add a signature, images, shapes, highlights or comments.'],
  ['Arrange pages', 'Rotate, reorder, delete, duplicate, insert and append pages.'],
  ['PDF tools', 'Merge, split, compress and remove a password you know.'],
  ['Convert files', 'Turn Word, text, web pages and pictures into PDF, or a PDF into Word, text or pictures.'],
  ['My Documents', 'Save your PDFs and continue where you stopped.'],
  ['Simple pricing', 'Edited PDFs are free with a small watermark, or KES 30 by M-Pesa without it.'],
];
const steps = ['Create a free account', 'Upload your document', 'Edit, sign or convert it', 'Download your PDF'];

export default function Landing({ onStart, onSignIn }) {
  return (
    <>
      <section className="wrap grid items-center gap-10 py-14 lg:grid-cols-2 lg:py-24">
        <div>
          <p className="mb-3 text-sm font-semibold uppercase tracking-widest text-brand-cyan">Online PDF editor and converter</p>
          <h1 className="text-4xl font-extrabold leading-tight sm:text-5xl">Edit, sign and convert your PDFs</h1>
          <p className="mt-4 max-w-md text-lg text-slate-400">Fix text, add your signature, arrange pages or convert a file, right in your browser.</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button className="btn-primary" onClick={onStart}>Get started</button>
            <button className="btn-ghost" onClick={onSignIn}>I have an account</button>
          </div>
        </div>
        <div aria-hidden="true" className="mx-auto w-full max-w-sm rotate-2 rounded-xl bg-white p-7 shadow-2xl shadow-brand-purple/30">
          <div className="h-4 w-44 rounded bg-navy-800" />
          {['w-full', 'w-11/12', 'w-full', 'w-3/4'].map((w, i) => <div key={i} className={`mt-4 h-2 ${w} rounded bg-slate-200`} />)}
          <div className="mt-5 h-6 w-4/5 rounded bg-amber-200" />
          {['w-full', 'w-10/12', 'w-2/3'].map((w, i) => <div key={i} className={`mt-4 h-2 ${w} rounded bg-slate-200`} />)}
          <svg viewBox="0 0 160 40" className="ml-auto mt-8 h-10 w-40 text-brand-blue" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
            <path d="M5 28c12-30 22-20 14 2 10-18 18-22 20-6 2 10 12-14 18-8s4 14 16 4 14-14 16-2 20 6 30-4 18 8 34 2" />
          </svg>
          <div className="ml-auto h-px w-40 bg-slate-400" />
        </div>
      </section>
      <section className="wrap grid gap-4 py-8 sm:grid-cols-2 lg:grid-cols-3">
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
