import React, { useEffect, useState } from 'react';
import { api, apiFile, saveFile } from './api.js';
import { toCvPreview } from './cvForm.js';
import Preview from './Preview.jsx';
import PdfPages from './studio/PdfPages.jsx';
import PayDialog from './studio/PayDialog.jsx';

const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const date = (d) => new Date(d).toLocaleDateString(undefined, { dateStyle: 'medium' });

export default function Documents({ open }) {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [preview, setPreview] = useState(null);
  const [paying, setPaying] = useState(null);

  const load = () => api('/documents').then((d) => { setList(d.documents); setError(''); }, (e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const act = async (work, done) => {
    setError(''); setNotice('');
    try { await work(); if (done) setNotice(done); } catch (e) { setError(e.message); }
  };
  const download = (doc, variant) => act(async () => {
    saveFile(await apiFile(`/documents/${doc.id}/file?variant=${variant}`), `${doc.name.replace(/\.pdf$/i, '')}${variant === 'clean' ? '-clean' : ''}.pdf`);
    await load();
  });
  const rename = (doc) => {
    const name = window.prompt('New name', doc.name);
    if (name?.trim()) act(async () => { await api(`/documents/${doc.id}`, { method: 'PATCH', json: { name } }); await load(); }, 'Renamed.');
  };
  const remove = (doc) => {
    if (!window.confirm(`Delete "${doc.name}"? This cannot be undone.`)) return;
    act(async () => { await api(`/documents/${doc.id}`, { method: 'DELETE' }); await load(); }, 'Deleted.');
  };
  const show = (doc) => act(async () => {
    if (doc.kind === 'cv') {
      const full = await api(`/documents/${doc.id}`);
      setPreview({ doc: full, cv: toCvPreview(full.data) });
    } else setPreview({ doc, bytes: await apiFile(`/documents/${doc.id}/source`) });
  });

  return (
    <div className="wrap max-w-4xl py-8">
      <h1 className="text-3xl font-extrabold">My Documents</h1>
      {error && <p role="alert" className="mt-4 rounded-lg bg-rose-500/10 p-3 text-sm text-rose-300">{error} <button type="button" className="link" onClick={load}>Try again</button></p>}
      {notice && <p role="status" className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">{notice}</p>}
      {!list && !error && <p className="mt-6 animate-pulse text-slate-400">Loading your documents...</p>}
      {list?.length === 0 && (
        <div className="card mt-6 text-center">
          <p className="text-slate-300">Nothing saved yet.</p>
          <div className="mt-4 flex justify-center gap-3">
            <button type="button" className="btn-primary" onClick={() => open('cv')}>Build a CV</button>
            <button type="button" className="btn-ghost" onClick={() => open('studio')}>Edit a PDF</button>
          </div>
        </div>
      )}
      <ul className="mt-6 space-y-3">
        {list?.map((doc) => (
          <li key={doc.id} className="card !p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate font-semibold text-white">{doc.name}</p>
                <p className="text-xs text-slate-500">{doc.kind === 'cv' ? `CV, ${doc.template} template` : `PDF, ${doc.pages} page(s), ${size(doc.size)}`} · created {date(doc.createdAt)} · changed {date(doc.updatedAt)}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${doc.kind === 'cv' || doc.paid ? 'bg-emerald-500/15 text-emerald-300' : 'bg-white/10 text-slate-300'}`}>
                {doc.kind === 'cv' ? 'Free download' : doc.paid ? 'Clean copy unlocked' : doc.freeExportedAt ? 'Downloaded with watermark' : 'Not exported'}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
              <button type="button" className="link" onClick={() => show(doc)}>Preview</button>
              <button type="button" className="link" onClick={() => open(doc.kind === 'cv' ? 'cv' : 'studio', doc.id)}>Continue editing</button>
              <button type="button" className="link" onClick={() => download(doc, 'free')}>{doc.kind === 'cv' ? 'Download' : 'Download free (watermark)'}</button>
              {doc.kind === 'pdf' && (doc.paid
                ? <button type="button" className="link" onClick={() => download(doc, 'clean')}>Download clean</button>
                : <button type="button" className="link" onClick={() => setPaying(doc)}>Download Clean PDF — KES 30</button>)}
              <button type="button" className="text-slate-300 hover:underline" onClick={() => rename(doc)}>Rename</button>
              <button type="button" className="text-rose-300 hover:underline" onClick={() => remove(doc)}>Delete</button>
            </div>
          </li>
        ))}
      </ul>
      {preview && (
        <div role="dialog" aria-modal="true" aria-label={`Preview of ${preview.doc.name}`} className="fixed inset-0 z-30 overflow-auto bg-black/80 p-4">
          <div className="mx-auto max-w-2xl space-y-3">
            <button type="button" className="btn-ghost bg-navy-900" onClick={() => setPreview(null)}>Close preview</button>
            {preview.cv ? <Preview cv={preview.cv} template={preview.doc.template} /> : <PdfPages bytes={preview.bytes} />}
          </div>
        </div>
      )}
      {paying && <PayDialog documentId={paying.id} name={paying.name} onClose={() => setPaying(null)} onPaid={load} />}
    </div>
  );
}
