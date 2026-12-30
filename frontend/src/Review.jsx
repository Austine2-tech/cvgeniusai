import React, { useState } from 'react';
import { api } from './api.js';

export const where = (path, form) => {
  const m = /^experience\.(\d+)\.bullets(?:\.(\d+))?$/.exec(path);
  if (!m) return 'Summary';
  const role = form.experience[m[1]]?.title || `Role ${+m[1] + 1}`;
  return m[2] === undefined ? `${role}, all points` : `${role}, point ${+m[2] + 1}`;
};

/** Suggestions are shown first; the CV only changes when one is accepted. */
export default function Review({ form, cv, onApply, onUndo, canUndo }) {
  const [result, setResult] = useState(null);
  const [instruction, setInstruction] = useState('');
  const [focus, setFocus] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const paragraphs = [...(cv.summary ? ['summary'] : []),
    ...cv.experience.flatMap((j, i) => j.bullets.map((_, n) => `experience.${i}.bullets.${n}`))];
  const text = (path) => {
    const m = /^experience\.(\d+)\.bullets\.(\d+)$/.exec(path);
    return m ? cv.experience[m[1]]?.bullets[m[2]] || '' : cv.summary;
  };

  async function ask() {
    setBusy(true); setError('');
    try { setResult(await api('/review', { json: { ...cv, instruction, focus } })); } catch (e) { setError(e.message); }
    setBusy(false);
  }
  // A full first draft (summary and points), offered as suggestions like any other change.
  async function generate() {
    setBusy(true); setError('');
    try {
      const { cv: draft } = await api('/generate', { json: cv });
      const changes = [['summary', cv.summary, draft.summary],
        ...cv.experience.map((j, i) => [`experience.${i}.bullets`, j.bullets.join('\n'), (draft.experience[i]?.bullets || []).join('\n')])];
      setResult({ missing: [], ats: [], suggestions: changes.filter(([, before, after]) => after && after !== before)
        .map(([path, before, after]) => ({ path, before, after })) });
    } catch (e) { setError(e.message); }
    setBusy(false);
  }
  const drop = (items) => setResult({ ...result, suggestions: result.suggestions.filter((s) => !items.includes(s)) });
  const accept = (items) => { onApply(items); drop(items); };

  return (
    <div className="space-y-3 rounded-xl border border-brand-purple/40 bg-brand-purple/5 p-4">
      <label className="label">Rewrite only one part (optional)
        <select className="input" value={focus} onChange={(e) => setFocus(e.target.value)}>
          <option value="">Review the whole CV</option>
          {paragraphs.map((p) => <option key={p} value={p}>{where(p, form)}: {text(p).slice(0, 50)}</option>)}
        </select>
      </label>
      <label className="label">Ask for a change (optional)
        <input className="input" maxLength={500} placeholder="For example: sound more confident, aim it at a bank job" value={instruction} onChange={(e) => setInstruction(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="btn-primary" disabled={busy} onClick={ask}>{busy ? 'Working...' : 'Get suggestions'}</button>
        <button type="button" className="btn-ghost" disabled={busy} onClick={generate}>Generate wording with AI</button>
        {canUndo && <button type="button" className="btn-ghost" onClick={onUndo}>Undo last accept</button>}
      </div>
      <p className="text-xs text-slate-400">Free. Your CV does not change until you accept a suggestion.</p>
      {error && <p role="alert" className="text-sm text-amber-300">{error}</p>}
      {result && <>
        {result.suggestions.length === 0 && <p className="text-sm">No wording changes left to show.</p>}
        {result.suggestions.length > 1 && <button type="button" className="link" onClick={() => accept(result.suggestions)}>Accept all {result.suggestions.length}</button>}
        {result.suggestions.map((s) => (
          <div key={s.path} className="space-y-1 rounded-lg border border-white/10 bg-navy-950 p-3 text-sm">
            <p className="text-xs font-semibold uppercase text-slate-500">{where(s.path, form)}</p>
            <p className="whitespace-pre-line text-slate-500 line-through">{s.before}</p>
            <p className="whitespace-pre-line text-white">{s.after}</p>
            {s.reason && <p className="text-xs text-slate-400">{s.reason}</p>}
            <div className="flex gap-3">
              <button type="button" className="link" onClick={() => accept([s])}>Accept</button>
              <button type="button" className="text-sm text-slate-400 hover:underline" onClick={() => drop([s])}>Keep mine</button>
            </div>
          </div>
        ))}
        {result.missing.length > 0 && <div className="text-sm"><p className="font-semibold">Missing or weak</p><ul className="ml-4 list-disc text-slate-300">{result.missing.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {result.ats.length > 0 && <div className="text-sm"><p className="font-semibold">Screening (ATS) tips</p><ul className="ml-4 list-disc text-slate-300">{result.ats.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      </>}
    </div>
  );
}
