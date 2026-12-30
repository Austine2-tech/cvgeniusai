import React, { useState } from 'react';
import { saveFile } from '../api.js';
import * as c from './convert.js';
import { DOCUMENT_ACCEPT, MAX_UPLOAD_LABEL, assertUploadSize, documentsToPdf } from './upload.js';

const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const MODES = {
  anypdf: ['Any document to PDF', DOCUMENT_ACCEPT, `Upload a PDF, Word (.docx), text, CSV, HTML or picture file up to ${MAX_UPLOAD_LABEL}. Several files become one PDF. The download is always a PDF.`],
  pdfdocx: ['PDF to Word', '.pdf', 'Keeps the text. The layout, images and tables are not reproduced.'],
  docxpdf: ['Word (.docx) to PDF', '.docx', 'Keeps headings, paragraphs, lists and table text. Fonts, images and page design are simplified.'],
  imgpdf: ['Pictures to PDF', '.png,.jpg,.jpeg,.gif,.webp,.bmp', 'One picture per page.'],
  pdfimg: ['PDF to pictures', '.pdf', 'Saves each page as a PNG image.'],
  pdftxt: ['PDF to text', '.pdf', 'Plain text only.'],
  txtpdf: ['Text to PDF', '.txt,.md,.csv,.tsv,.log', 'A simple page layout. Latin characters only.'],
};

export default function Convert({ openInEditor }) {
  const [mode, setMode] = useState('anypdf');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pdf, setPdf] = useState(null);
  const [, accept, about] = MODES[mode];
  const multiple = mode === 'anypdf' || mode === 'imgpdf';

  async function run(event) {
    const picked = [...event.target.files];
    event.target.value = '';
    if (!picked.length) return;
    setBusy(true); setMessage(''); setPdf(null);
    try {
      assertUploadSize(picked);
      if (mode === 'anypdf') {
        setPdf(await documentsToPdf(picked));
        setMessage('Your PDF is ready. Download it, or open it in the editor first.');
        return;
      }
      const files = await Promise.all(picked.map(async (f) => ({ name: f.name.replace(/\.[^.]+$/, ''), bytes: new Uint8Array(await f.arrayBuffer()) })));
      const { name, bytes } = files[0];
      if (mode === 'pdfdocx') saveFile(await c.pdfToDocx(bytes), `${name}.docx`, DOCX);
      if (mode === 'pdftxt') saveFile(await c.pdfToText(bytes), `${name}.txt`, 'text/plain');
      if (mode === 'pdfimg') (await c.pdfToImages(bytes)).forEach((png, i) => saveFile(png, `${name}-page-${i + 1}.png`, 'image/png'));
      if (mode === 'docxpdf') setPdf({ name: `${name}.pdf`, bytes: await c.docxToPdf(bytes) });
      if (mode === 'imgpdf') setPdf(await documentsToPdf(picked));
      if (mode === 'txtpdf') setPdf({ name: `${name}.pdf`, bytes: await c.textToPdf(new TextDecoder().decode(bytes).split('\n').map((text) => ({ text }))) });
      setMessage(mode.endsWith('pdf') ? 'Your PDF is ready. Download it, or open it in the editor first.' : 'Done. Check your downloads.');
    } catch (e) { setMessage(e.message || 'That file could not be converted.'); }
    finally { setBusy(false); }
  }

  return (
    <section className="card mx-auto max-w-3xl space-y-4">
      <h2 className="text-xl font-bold">Convert files</h2>
      <label className="label">Conversion
        <select className="input" value={mode} onChange={(e) => { setMode(e.target.value); setMessage(''); setPdf(null); }}>
          {Object.entries(MODES).map(([k, [label]]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>
      <p className="text-sm text-slate-400">{about} Maximum {MAX_UPLOAD_LABEL} per file. Your files stay on this device.</p>
      <label className="label">Choose document{multiple ? 's' : ''} (up to {MAX_UPLOAD_LABEL} each)
        <input key={mode} type="file" className="input" accept={accept} multiple={multiple} disabled={busy} onChange={run} />
      </label>
      {busy && <p className="animate-pulse text-slate-400">Converting...</p>}
      {message && <p role="status" className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300">{message}</p>}
      {pdf && (
        <div className="flex flex-wrap gap-3">
          <button type="button" className="btn-primary" onClick={() => saveFile(pdf.bytes, pdf.name)}>Download PDF</button>
          <button type="button" className="btn-ghost" onClick={() => openInEditor(pdf)}>Open in editor</button>
        </div>
      )}
    </section>
  );
}
