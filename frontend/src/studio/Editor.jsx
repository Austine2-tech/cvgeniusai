import React, { useEffect, useRef, useState } from 'react';
import { api, apiFile, saveFile } from '../api.js';
import { merge } from '../pdfEngine.js';
import { textEngine } from './pdfText.js';
import { addItems, arrange } from './overlay.js';
import { usePdf, PageCanvas } from './PdfPages.jsx';
import PdfPages from './PdfPages.jsx';
import PayDialog from './PayDialog.jsx';
import SignaturePad from './SignaturePad.jsx';

const MAX = 10 * 1048576;
const TOOLS = [['edit', 'Edit text'], ['text', 'Add text'], ['date', 'Date'], ['image', 'Image / logo'], ['sign', 'Signature'],
  ['rect', 'Box'], ['ellipse', 'Circle'], ['line', 'Line'], ['highlight', 'Highlight'], ['underline', 'Underline'],
  ['strike', 'Strike out'], ['draw', 'Draw'], ['note', 'Comment'], ['whiteout', 'Cover']];
const DRAG = ['rect', 'ellipse', 'line', 'highlight', 'underline', 'strike', 'whiteout'];
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const unhex = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16));

export default function Editor({ initial, onDirty }) {
  const [history, setHistory] = useState([]); // versions of the file; history[at] is current
  const [at, setAt] = useState(0);
  const [saved, setSaved] = useState(null); // the version the server has
  const [docId, setDocId] = useState(null);
  const [name, setName] = useState('');
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1.3);
  const [tool, setTool] = useState('edit');
  const [view, setView] = useState(null); // pdf.js viewport of the page on screen
  const [runs, setRuns] = useState(null);
  const [run, setRun] = useState(null); // selected text and its pending changes
  const [style, setStyle] = useState({ text: '', size: 12, color: [0, 0, 0], family: 'sans', bold: false, italic: false, width: 140 });
  const [image, setImage] = useState(null);
  const [drag, setDrag] = useState(null);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [preview, setPreview] = useState(false);
  const [paying, setPaying] = useState(false);
  const surface = useRef(null);

  const bytes = history[at];
  const [doc, error] = usePdf(bytes);
  const dirty = Boolean(bytes) && bytes !== saved;
  useEffect(() => { onDirty?.(dirty); }, [dirty]);
  useEffect(() => () => onDirty?.(false), []);
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const load = (data, label, id = null, stored = false) => {
    setHistory([data]); setAt(0); setSaved(stored ? data : null); setDocId(id); setName(label); setPage(1); setRun(null); setMessage('');
  };

  useEffect(() => {
    if (!initial) return;
    if (initial.bytes) {
      if (!dirty || window.confirm('Replace the file in the editor? Unsaved changes will be lost.')) load(initial.bytes, initial.name);
      return;
    }
    setBusy('open');
    Promise.all([api(`/documents/${initial.id}`), apiFile(`/documents/${initial.id}/source`)])
      .then(([info, data]) => load(data, info.name, initial.id, true), (e) => setMessage(e.message))
      .finally(() => setBusy(''));
  }, [initial]);

  // Text positions for the page on screen.
  useEffect(() => {
    let stopped = false;
    setRuns(null); setRun(null);
    if (!bytes || !doc || page > doc.numPages) return undefined;
    textEngine().then((engine) => { if (!stopped) setRuns(engine.runs(bytes, page - 1)); })
      .catch(() => { if (!stopped) { setRuns([]); setMessage('Text editing is not available for this file.'); } });
    return () => { stopped = true; };
  }, [bytes, page, doc]);
  useEffect(() => { if (doc && page > doc.numPages) setPage(doc.numPages); }, [doc]);

  const push = (next) => {
    if (next.length > MAX) throw new Error('The file would be larger than 10 MB. Use a smaller image.');
    const list = [...history.slice(0, at + 1), next].slice(-20);
    setHistory(list); setAt(list.length - 1);
  };
  const work = async (label, fn) => {
    setBusy(label); setMessage('');
    try { await fn(); } catch (e) { setMessage(e.message || 'That did not work.'); }
    setBusy('');
  };

  async function pick(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (dirty && !window.confirm('Open another file? Unsaved changes will be lost.')) return;
    if (file.size > MAX) return setMessage('PDFs up to 10 MB can be edited.');
    return load(new Uint8Array(await file.arrayBuffer()), file.name);
  }

  const add = (item) => work('add', async () => push(await addItems(bytes, page - 1, [item])));

  // Screen position (CSS pixels) to PDF coordinates, allowing for the canvas being shrunk to fit.
  const locate = (event) => {
    const box = surface.current.getBoundingClientRect();
    const k = view.width / box.width;
    const screen = [(event.clientX - box.left) * k, (event.clientY - box.top) * k];
    return { screen, pdf: view.convertToPdfPoint(...screen) };
  };

  function down(event) {
    if (!view || busy || tool === 'edit') return;
    const p = locate(event);
    const color = style.color;
    if (DRAG.includes(tool) || tool === 'draw') {
      event.currentTarget.setPointerCapture(event.pointerId);
      return setDrag({ start: p, end: p, points: [p] });
    }
    const [x, y] = p.pdf;
    if (tool === 'text' || tool === 'date') {
      const text = tool === 'date' ? new Date().toLocaleDateString('en-GB') : style.text.trim();
      if (!text) return setMessage('Type the text in the panel first, then click on the page.');
      return add({ type: 'text', x, y, text, size: style.size, color, family: style.family, bold: style.bold, italic: style.italic });
    }
    if (tool === 'image' || tool === 'sign') {
      if (!image) return setMessage(tool === 'sign' ? 'Draw or upload your signature in the panel first.' : 'Choose an image in the panel first.');
      return add({ type: 'image', x, y, width: style.width, ...image });
    }
    if (tool === 'note') {
      const text = window.prompt('Comment');
      if (text?.trim()) add({ type: 'note', x, y, text: text.trim() });
    }
    return undefined;
  }
  const move = (event) => {
    if (!drag) return;
    const p = locate(event);
    setDrag({ ...drag, end: p, points: tool === 'draw' ? [...drag.points, p] : drag.points });
  };
  const up = () => {
    if (!drag) return;
    const { start, end, points } = drag;
    setDrag(null);
    if (tool === 'draw') { if (points.length > 1) add({ type: 'draw', points: points.map((p) => p.pdf), color: style.color }); return; }
    if (Math.hypot(end.screen[0] - start.screen[0], end.screen[1] - start.screen[1]) < 5) return;
    add({ type: tool, a: start.pdf, b: end.pdf, color: style.color });
  };

  // ---- editing existing text ----
  const select = (r) => setRun({ id: r.id, from: r, text: r.text.trimEnd(), size: Math.round(r.height * 10) / 10, color: r.color,
    family: r.family, bold: r.bold, italic: r.italic, align: 'left', underline: false, paragraph: false });
  const asParagraph = (on) => work('select', async () => {
    const engine = await textEngine();
    setRun({ ...run, paragraph: on, align: 'left', text: on ? engine.paragraph(bytes, page - 1, run.id).text : run.from.text.trimEnd() });
  });
  const applyText = (text) => work('text', async () => {
    const engine = await textEngine();
    const changed = (k) => (run[k] !== run.from[k] ? run[k] : undefined);
    const out = engine.edit(bytes, page - 1, { id: run.id, text, paragraph: run.paragraph, align: run.align,
      size: run.size !== Math.round(run.from.height * 10) / 10 ? run.size : undefined,
      color: hex(run.color) !== hex(run.from.color) ? run.color : undefined,
      bold: changed('bold'), italic: changed('italic'), family: changed('family') });
    let next = out.bytes;
    if (run.underline) next = await addItems(next, page - 1, out.underline.map((u) => ({ type: 'line', a: [u.x, u.y], b: [u.x + u.width, u.y], color: u.color })));
    push(next);
    if (out.substituted && text) setMessage(`The original font (${run.from.name || 'unknown'}) cannot spell the new text or style, so the closest standard font was used. Undo if you do not like it.`);
  });

  // ---- pages ----
  const identity = () => Array.from({ length: doc.numPages }, (_, i) => ({ from: i, rotate: 0 }));
  const pages = (change, goTo) => work('pages', async () => { const plan = identity(); change(plan); push(await arrange(bytes, plan)); if (goTo) setPage(goTo); });
  const swap = (by) => pages((p) => { [p[page - 1], p[page - 1 + by]] = [p[page - 1 + by], p[page - 1]]; }, page + by);
  const append = (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (file) work('pages', async () => push(await merge([bytes, new Uint8Array(await file.arrayBuffer())])));
  };

  // ---- saving and downloading ----
  async function save() {
    if (!dirty && docId) return docId;
    const send = (id) => api(`/documents/pdf?name=${encodeURIComponent(name)}${id ? `&id=${id}` : ''}`, { pdf: bytes });
    let out;
    try { out = await send(docId); } catch (e) {
      if (e.message !== 'Document not found.') throw e;
      out = await send(null);
    }
    setDocId(out.id); setSaved(bytes);
    return out.id;
  }
  const free = () => work('free', async () => {
    const out = !dirty && docId ? await apiFile(`/documents/${docId}/file?variant=free`)
      : await apiFile(`/watermark?name=${encodeURIComponent(name)}`, { pdf: bytes });
    saveFile(out, `${name.replace(/\.pdf$/i, '')}.pdf`);
  });
  const clean = () => work('clean', async () => { await save(); setPaying(true); });

  const upload = (
    <label className="label">Open a PDF (up to 10 MB)
      <input type="file" accept="application/pdf,.pdf" className="input" onChange={pick} />
    </label>
  );
  if (!bytes) {
    return (
      <section className="card mx-auto max-w-lg space-y-3">
        <h2 className="text-xl font-bold">PDF editor</h2>
        <p className="text-sm text-slate-400">Upload a CV or any other PDF. You can change its text, sign it, mark it up and rearrange its pages.</p>
        {busy === 'open' ? <p className="animate-pulse text-slate-400">Opening...</p> : upload}
        {message && <p role="alert" className="text-sm text-amber-300">{message}</p>}
      </section>
    );
  }

  const chip = (on) => `rounded-lg px-2.5 py-1.5 text-sm font-medium ${on ? 'bg-brand-gradient text-white' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`;
  const percent = (r) => {
    const [x1, y1, x2, y2] = view.convertToViewportRectangle([r.left, r.bottom, r.right, r.top]);
    return { left: `${(Math.min(x1, x2) / view.width) * 100}%`, top: `${(Math.min(y1, y2) / view.height) * 100}%`,
      width: `${(Math.abs(x2 - x1) / view.width) * 100}%`, height: `${(Math.abs(y2 - y1) / view.height) * 100}%` };
  };
  const set = (k) => (e) => setStyle({ ...style, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'number' ? Number(e.target.value) : e.target.value });
  const styleFields = (value, change) => (
    <>
      <div className="grid grid-cols-2 gap-2">
        <label className="label">Size<input className="input" type="number" min="5" max="90" step="0.5" value={value.size} onChange={(e) => change('size', Number(e.target.value))} /></label>
        <label className="label">Colour<input className="input h-[2.9rem]" type="color" value={hex(value.color)} onChange={(e) => change('color', unhex(e.target.value))} /></label>
      </div>
      <label className="label">Font
        <select className="input" value={value.family} onChange={(e) => change('family', e.target.value)}>
          <option value="sans">Sans (Helvetica)</option><option value="serif">Serif (Times)</option><option value="mono">Monospace (Courier)</option>
        </select>
      </label>
      <div className="flex gap-4 text-sm">
        <label><input type="checkbox" checked={value.bold} onChange={(e) => change('bold', e.target.checked)} /> <b>Bold</b></label>
        <label><input type="checkbox" checked={value.italic} onChange={(e) => change('italic', e.target.checked)} /> <i>Italic</i></label>
      </div>
    </>
  );
  const chooseImage = async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 3 * 1048576) return setMessage('Use a PNG or JPG up to 3 MB.');
    return setImage({ data: new Uint8Array(await file.arrayBuffer()), mime: file.type });
  };

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 !p-3">
        <input aria-label="Document name" className="input !mt-0 max-w-56 !py-1.5 !text-sm" value={name} onChange={(e) => { setName(e.target.value); setSaved(null); }} />
        <button type="button" className={chip(false)} disabled={at === 0 || Boolean(busy)} onClick={() => setAt(at - 1)}>↶ Undo</button>
        <button type="button" className={chip(false)} disabled={at === history.length - 1 || Boolean(busy)} onClick={() => setAt(at + 1)}>↷ Redo</button>
        <button type="button" className={chip(false)} disabled={Boolean(busy)} onClick={() => work('save', async () => { await save(); setMessage('Saved to My Documents.'); })}>{busy === 'save' ? 'Saving...' : dirty ? 'Save' : 'Saved ✓'}</button>
        <span className="flex-1" />
        <button type="button" className="btn-ghost !py-1.5" onClick={() => setPreview(true)}>Preview</button>
        <button type="button" className="btn-ghost !py-1.5" disabled={Boolean(busy)} onClick={free}>{busy === 'free' ? 'Preparing...' : 'Download free (watermark)'}</button>
        <button type="button" className="btn-primary !py-1.5" disabled={Boolean(busy)} onClick={clean}>Download Clean PDF — KES 30</button>
      </div>

      <div role="toolbar" aria-label="Editing tools" className="flex gap-1.5 overflow-x-auto pb-1">
        {TOOLS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={tool === key} className={`whitespace-nowrap ${chip(tool === key)}`}
            onClick={() => { setTool(key); setRun(null); setImage(null); setStyle({ ...style, width: key === 'sign' ? 140 : 110 }); }}>{label}</button>
        ))}
      </div>
      {(message || error) && <p role="status" className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300">{error || message}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-w-0 rounded-2xl bg-black/30 p-3">
          <div className="mb-2 flex flex-wrap items-center justify-center gap-2 text-sm">
            <button type="button" className={chip(false)} disabled={page <= 1} onClick={() => setPage(page - 1)}>‹ Previous</button>
            <span>Page {page} of {doc?.numPages || '…'}</span>
            <button type="button" className={chip(false)} disabled={!doc || page >= doc.numPages} onClick={() => setPage(page + 1)}>Next ›</button>
            <button type="button" aria-label="Zoom out" className={chip(false)} onClick={() => setZoom(Math.max(0.7, zoom - 0.3))}>−</button>
            <button type="button" aria-label="Zoom in" className={chip(false)} onClick={() => setZoom(Math.min(2.5, zoom + 0.3))}>+</button>
            {busy && <span className="animate-pulse text-slate-400">Working...</span>}
          </div>
          <div className="overflow-auto">
            <div ref={surface} data-testid="page" onPointerDown={down} onPointerMove={move} onPointerUp={up}
              className={`relative mx-auto w-fit max-w-full select-none ${tool === 'edit' ? '' : 'cursor-crosshair touch-none'}`}>
              {doc && page <= doc.numPages && <PageCanvas doc={doc} number={page} scale={zoom} onViewport={setView} className="block h-auto max-w-full" />}
              {tool === 'edit' && view && runs?.map((r) => (
                <button key={r.id} type="button" title="Edit this text" aria-label={`Edit "${r.text}"`} style={percent(r)} onClick={() => select(r)}
                  className={`absolute rounded-sm border ${run?.id === r.id ? 'border-brand-purple bg-brand-purple/20' : 'border-transparent hover:border-brand-blue hover:bg-brand-blue/10'}`} />
              ))}
              {drag && view && (
                <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${view.width} ${view.height}`}>
                  {tool === 'draw' ? <polyline points={drag.points.map((p) => p.screen.join()).join(' ')} fill="none" stroke={hex(style.color)} strokeWidth="2" />
                    : tool === 'line' ? <line x1={drag.start.screen[0]} y1={drag.start.screen[1]} x2={drag.end.screen[0]} y2={drag.end.screen[1]} stroke={hex(style.color)} strokeWidth="2" />
                      : <rect x={Math.min(drag.start.screen[0], drag.end.screen[0])} y={Math.min(drag.start.screen[1], drag.end.screen[1])}
                        width={Math.abs(drag.end.screen[0] - drag.start.screen[0])} height={Math.abs(drag.end.screen[1] - drag.start.screen[1])} fill="rgba(139,92,246,0.2)" stroke="#8b5cf6" />}
                </svg>
              )}
            </div>
          </div>
        </div>

        <aside className="space-y-3">
          <div className="card space-y-3 !p-4">
            {tool === 'edit' && !run && (runs && runs.length === 0
              ? <p className="text-sm text-amber-300">No editable text on this page. It may be a scan or a picture. You can use Cover and then Add text on top. Text recognition (OCR) is not supported yet.</p>
              : <p className="text-sm text-slate-400">{runs ? 'Click any text on the page to change it.' : 'Reading the page...'}</p>)}
            {tool === 'edit' && run && <>
              <label className="label">Text
                <textarea className="input" rows={run.paragraph ? 7 : 2} value={run.text} onChange={(e) => setRun({ ...run, text: e.target.value })} />
              </label>
              <label className="flex gap-2 text-sm"><input type="checkbox" checked={run.paragraph} onChange={(e) => asParagraph(e.target.checked)} /> Edit the whole paragraph</label>
              <p className="text-xs text-slate-500">Detected font: {run.from.name || 'unknown'}</p>
              {styleFields(run, (k, v) => setRun({ ...run, [k]: v }))}
              {!run.paragraph && (
                <label className="label">Keep aligned
                  <select className="input" value={run.align} onChange={(e) => setRun({ ...run, align: e.target.value })}>
                    <option value="left">Left edge</option><option value="center">Centre</option><option value="right">Right edge</option>
                  </select>
                </label>
              )}
              <label className="flex gap-2 text-sm"><input type="checkbox" checked={run.underline} onChange={(e) => setRun({ ...run, underline: e.target.checked })} /> Add underline</label>
              <div className="flex gap-2">
                <button type="button" className="btn-primary flex-1" disabled={Boolean(busy)} onClick={() => applyText(run.text)}>Apply</button>
                <button type="button" className="btn-ghost" disabled={Boolean(busy)} onClick={() => applyText('')}>Delete</button>
              </div>
            </>}
            {tool === 'text' && <>
              <label className="label">New text (name, phone, anything)
                <textarea className="input" rows={3} value={style.text} onChange={set('text')} />
              </label>
              {styleFields(style, (k, v) => setStyle({ ...style, [k]: v }))}
              <p className="text-xs text-slate-400">Click where the first line should start.</p>
            </>}
            {tool === 'date' && <><p className="text-sm text-slate-400">Click the page to place today's date.</p>{styleFields(style, (k, v) => setStyle({ ...style, [k]: v }))}</>}
            {(tool === 'image' || tool === 'sign') && <>
              {tool === 'sign' && <SignaturePad onDone={setImage} />}
              <label className="label">{tool === 'sign' ? 'Or upload a signature picture' : 'PNG or JPG image'}
                <input type="file" accept="image/png,image/jpeg" className="input" onChange={chooseImage} />
              </label>
              <label className="label">Width on page<input type="range" min="30" max="450" value={style.width} onChange={(e) => setStyle({ ...style, width: Number(e.target.value) })} className="w-full" /></label>
              <p className="text-xs text-slate-400">{image ? 'Ready. Click where its bottom-left corner should go.' : 'Nothing chosen yet.'}</p>
            </>}
            {[...DRAG, 'draw'].includes(tool) && <>
              <p className="text-sm text-slate-400">Drag on the page.{tool === 'whiteout' ? ' This covers the area in white; the content underneath stays inside the file, so do not use it to hide secrets.' : ''}</p>
              {!['highlight', 'whiteout'].includes(tool) && <label className="label">Colour<input type="color" className="input h-11" value={hex(style.color)} onChange={(e) => setStyle({ ...style, color: unhex(e.target.value) })} /></label>}
            </>}
            {tool === 'note' && <p className="text-sm text-slate-400">Click the page to attach a comment. PDF readers show it as a note icon.</p>}
          </div>

          <div className="card space-y-2 !p-4">
            <h3 className="text-sm font-semibold">Page {page}</h3>
            <div className="grid grid-cols-2 gap-1.5">
              <button type="button" className={chip(false)} disabled={Boolean(busy)} onClick={() => pages((p) => { p[page - 1].rotate = 90; })}>Rotate</button>
              <button type="button" className={chip(false)} disabled={Boolean(busy) || doc?.numPages < 2} onClick={() => { if (window.confirm(`Delete page ${page}?`)) pages((p) => p.splice(page - 1, 1)); }}>Delete</button>
              <button type="button" className={chip(false)} disabled={Boolean(busy)} onClick={() => pages((p) => p.splice(page, 0, { from: page - 1, rotate: 0 }), page + 1)}>Duplicate</button>
              <button type="button" className={chip(false)} disabled={Boolean(busy)} onClick={() => pages((p) => p.splice(page, 0, { from: null }), page + 1)}>Insert blank</button>
              <button type="button" className={chip(false)} disabled={Boolean(busy) || page <= 1} onClick={() => swap(-1)}>Move earlier</button>
              <button type="button" className={chip(false)} disabled={Boolean(busy) || page >= (doc?.numPages || 1)} onClick={() => swap(1)}>Move later</button>
            </div>
            <label className="label">Add pages from another PDF<input type="file" accept="application/pdf,.pdf" className="input !text-xs" onChange={append} /></label>
          </div>
          <div className="card !p-4">{upload}</div>
        </aside>
      </div>

      {preview && (
        <div role="dialog" aria-modal="true" aria-label="Preview" className="fixed inset-0 z-30 overflow-auto bg-black/85 p-4">
          <div className="mx-auto max-w-2xl space-y-3">
            <button type="button" className="btn-ghost bg-navy-900" onClick={() => setPreview(false)}>Back to editing</button>
            <p className="text-sm text-slate-300">This is your actual file. The free download also has a faint “Designed by GazaDev” line at the bottom of each page.</p>
            <PdfPages bytes={bytes} />
          </div>
        </div>
      )}
      {paying && <PayDialog documentId={docId} name={name} onClose={() => setPaying(false)} />}
    </div>
  );
}
