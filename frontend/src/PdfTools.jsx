import React, { useEffect, useRef, useState } from 'react';
import * as engine from './pdfEngine.js';

const MAX_MB = 50;
const TOOLS = {
  preview: ['Preview', 'Read a PDF page by page.'],
  merge: ['Merge', 'Join several PDFs into one, in the order shown.'],
  split: ['Split', 'Keep chosen pages, or save every page separately.'],
  compress: ['Compress', 'Try to make a PDF smaller.'],
  unlock: ['Remove password', 'Save an unlocked copy of a PDF whose password you know.'],
};
const size = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const base = (name) => name.replace(/\.pdf$/i, '');

function parseRange(value, pages) {
  const range = value.replace(/\s/g, '');
  if (!/^\d+(-\d+)?(,\d+(-\d+)?)*$/.test(range)) throw new Error('Write pages like 1-3, 5');
  if (range.split(/[,-]/).some((n) => +n < 1 || +n > pages)) throw new Error(`This PDF has ${pages} page(s).`);
  return range;
}

function Viewer({ file }) {
  const canvas = useRef(null);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  useEffect(() => {
    const task = engine.openForRender(file.bytes);
    let stopped = false; // a cancelled load must not report an error
    setDoc(null); setPage(1); setError('');
    task.promise.then((d) => { if (!stopped) setDoc(d); }, (e) => {
      if (!stopped) setError(e.name === 'PasswordException' ? 'This PDF is password protected. Use Remove password first.' : 'This file could not be opened.');
    });
    return () => { stopped = true; task.destroy().catch(() => {}); };
  }, [file]);

  useEffect(() => {
    if (!doc) return undefined;
    let task;
    let stopped = false;
    doc.getPage(page).then((p) => {
      if (stopped) return;
      const viewport = p.getViewport({ scale: 1.5 });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      task = p.render({ canvasContext: canvas.current.getContext('2d'), viewport });
      task.promise.catch(() => {});
    }).catch(() => {});
    return () => { stopped = true; task?.cancel(); };
  }, [doc, page]);

  if (error) return <p role="alert" className="text-amber-300">{error}</p>;
  if (!doc) return <p className="text-slate-400">Opening...</p>;
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <button type="button" className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span className="text-sm">Page {page} of {doc.numPages}</span>
        <button type="button" className="btn-ghost" disabled={page >= doc.numPages} onClick={() => setPage(page + 1)}>Next</button>
      </div>
      <canvas ref={canvas} className="mx-auto h-auto max-w-full rounded-lg bg-white" />
    </div>
  );
}

// `only` shows a single tool, for use as a PDF Studio tab.
export default function PdfTools({ only }) {
  const [tool, setTool] = useState(only || 'preview');
  const [files, setFiles] = useState([]);
  const [range, setRange] = useState('');
  const [password, setPassword] = useState('');
  const [strong, setStrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [results, setResults] = useState([]);
  const many = tool === 'merge';
  const file = files[0];

  useEffect(() => () => results.forEach((r) => URL.revokeObjectURL(r.url)), [results]);

  const reset = () => { setResults([]); setMessage(''); };
  const choose = (key) => { setTool(key); setFiles([]); setPassword(''); setRange(''); reset(); };

  async function add(event) {
    const picked = [...event.target.files];
    event.target.value = '';
    reset();
    if (picked.some((f) => f.size > MAX_MB * 1048576)) return setMessage(`Each file must be ${MAX_MB} MB or smaller.`);
    const read = await Promise.all(picked.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })));
    setFiles(many ? [...files, ...read] : read.slice(0, 1));
  }

  const move = (i, by) => {
    const next = [...files];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    setFiles(next); reset();
  };

  const link = (name, bytes) => ({ name, size: bytes.length, url: URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })) });

  async function run(work) {
    setBusy(true); reset();
    try { await work(); } catch (e) { setMessage(e.message || 'Something went wrong.'); }
    setBusy(false);
  }

  const go = () => run(async () => {
    if (tool === 'merge') return setResults([link('merged.pdf', await engine.merge(files.map((f) => f.bytes)))]);
    if (tool === 'unlock') {
      const out = await engine.unlock(file.bytes, password);
      setPassword('');
      return setResults([link(`${base(file.name)}-unlocked.pdf`, out)]);
    }
    if (tool === 'split') {
      const pages = await engine.pageCount(file.bytes);
      return setResults([link(`${base(file.name)}-pages.pdf`, await engine.extract(file.bytes, parseRange(range, pages)))]);
    }
    await engine.pageCount(file.bytes); // fails early on locked or damaged files
    const out = strong ? await engine.compressStrong(file.bytes) : await engine.compressLight(file.bytes);
    if (out.length >= file.bytes.length) return setMessage(`Could not make it smaller (${size(file.bytes.length)}). Keep your original.`);
    setMessage(`${size(file.bytes.length)} reduced to ${size(out.length)}.`);
    return setResults([link(`${base(file.name)}-small.pdf`, out)]);
  });

  const splitAll = () => run(async () => {
    const pages = await engine.pageCount(file.bytes);
    if (pages > 50) throw new Error('Saving every page works for up to 50 pages. Choose a page range instead.');
    const list = [];
    for (let n = 1; n <= pages; n += 1) list.push(link(`${base(file.name)}-page-${n}.pdf`, await engine.extract(file.bytes, String(n))));
    setResults(list);
  });

  const ready = many ? files.length > 1 : Boolean(file) && (tool !== 'unlock' || password) && (tool !== 'split' || range);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {!only && <nav aria-label="PDF tools" className="flex flex-wrap gap-2">
        {Object.entries(TOOLS).map(([key, [label]]) => (
          <button key={key} type="button" aria-pressed={tool === key} onClick={() => choose(key)} disabled={busy}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${tool === key ? 'bg-brand-gradient text-white' : 'bg-white/5 text-slate-400 hover:text-white'}`}>
            {label}
          </button>
        ))}
      </nav>}
      <section className="card space-y-4">
        <div>
          <h2 className="text-xl font-bold">{TOOLS[tool][0]}</h2>
          <p className="mt-1 text-sm text-slate-400">{TOOLS[tool][1]} Your files stay on this device.</p>
        </div>
        <label className="label">{many ? 'Add PDF files' : 'Choose a PDF'}
          <input key={tool} className="input" type="file" accept="application/pdf,.pdf" multiple={many} onChange={add} disabled={busy} />
        </label>
        {files.length > 0 && (
          <ul className="space-y-2">
            {files.map((f, i) => (
              <li key={`${f.name}-${i}`} className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{f.name} ({size(f.bytes.length)})</span>
                {many && <>
                  <button type="button" aria-label={`Move ${f.name} up`} className="px-2 disabled:opacity-30" disabled={i === 0 || busy} onClick={() => move(i, -1)}>↑</button>
                  <button type="button" aria-label={`Move ${f.name} down`} className="px-2 disabled:opacity-30" disabled={i === files.length - 1 || busy} onClick={() => move(i, 1)}>↓</button>
                  <button type="button" className="text-rose-300" disabled={busy} onClick={() => { setFiles(files.filter((_, n) => n !== i)); reset(); }}>Remove</button>
                </>}
              </li>
            ))}
          </ul>
        )}
        {tool === 'split' && file && (
          <label className="label">Pages to keep
            <input className="input" placeholder="1-3, 5" value={range} onChange={(e) => setRange(e.target.value)} />
          </label>
        )}
        {tool === 'unlock' && file && (
          <label className="label">Current password
            <input className="input" type="password" autoComplete="off" value={password} onChange={(e) => setPassword(e.target.value)} />
            <span className="mt-1 block text-xs text-slate-500">Only unlock files you have the right to open. Forgotten passwords cannot be recovered here.</span>
          </label>
        )}
        {tool === 'compress' && file && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={strong} onChange={(e) => setStrong(e.target.checked)} />
            <span>Strong compression. Pages become pictures, so text cannot be selected or read by screening software. Do not use it on a document you will submit.</span>
          </label>
        )}
        {tool !== 'preview' && (
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn-primary" disabled={!ready || busy} onClick={go}>
              {busy ? 'Working...' : tool === 'split' ? 'Extract pages' : TOOLS[tool][0]}
            </button>
            {tool === 'split' && <button type="button" className="btn-ghost" disabled={!file || busy} onClick={splitAll}>Save every page</button>}
          </div>
        )}
        {message && <p role="status" className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300">{message}</p>}
        {results.length > 0 && (
          <ul className="space-y-2">
            {results.map((r) => <li key={r.url}><a className="link" href={r.url} download={r.name}>Download {r.name}</a> <span className="text-xs text-slate-500">{size(r.size)}</span></li>)}
          </ul>
        )}
        {tool === 'preview' && file && <Viewer file={file} />}
      </section>
    </div>
  );
}
