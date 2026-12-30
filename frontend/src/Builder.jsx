import React, { useState } from 'react';
import { api, apiFile, saveFile } from './api.js';
import Preview from './Preview.jsx';
import Review from './Review.jsx';
import { TEMPLATES } from './templates.js';

export const draftKey = (user) => `cv-draft-${user.id}`;
const job = () => ({ title: '', company: '', dates: '', bullets: '' });
const school = () => ({ course: '', school: '', dates: '' });
const empty = { type: 'professional', name: '', email: '', phone: '', location: '', link: '', target: '',
  template: 'modern', summary: '', experience: [job()], education: [school()], skills: '', certifications: '' };

const split = (s, by) => s.split(by).map((x) => x.trim()).filter(Boolean);
export const toApi = (f) => ({ ...f, skills: split(f.skills, ','), certifications: split(f.certifications, '\n'),
  experience: f.experience.map((j) => ({ ...j, bullets: split(j.bullets, '\n') })) });

export function loadDraft(key) {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(key)) }; } catch { return empty; }
}

const STEPS = ['CV type', 'About you', 'Experience', 'Education', 'Skills', 'Template', 'Review'];

export default function Builder({ user }) {
  const key = draftKey(user);
  const [form, setForm] = useState(() => {
    const draft = loadDraft(key);
    return { ...draft, email: draft.email || user.email || '' };
  });
  const [step, setStep] = useState(0);
  const [wantsReview, setWantsReview] = useState(null); // null until the question is answered
  const [history, setHistory] = useState([]);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');

  const update = (next) => {
    setForm(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* storage blocked */ }
  };
  const set = (name) => (e) => update({ ...form, [name]: e.target.value });
  const setRow = (group, i, name) => (e) =>
    update({ ...form, [group]: form[group].map((r, n) => (n === i ? { ...r, [name]: e.target.value } : r)) });

  const field = (name, label, props = {}) => (
    <label className="label">{label}
      <input className="input" value={form[name]} onChange={set(name)} {...props} />
    </label>
  );
  const rowField = (group, i, name, label) => (
    <label className="label">{label}
      <input className="input" value={form[group][i][name]} onChange={setRow(group, i, name)} />
    </label>
  );
  const addRow = (group, make) => update({ ...form, [group]: [...form[group], make()] });
  const removeRow = (group, i) => update({ ...form, [group]: form[group].filter((_, n) => n !== i) });
  const rowHead = (group, i, title) => (
    <div className="flex items-center justify-between">
      <h3 className="font-semibold">{title} {i + 1}</h3>
      {form[group].length > 1 && <button type="button" className="text-sm text-rose-300 hover:underline" onClick={() => removeRow(group, i)}>Remove</button>}
    </div>
  );

  async function run(what, fn) {
    if (!form.name.trim() || !form.email.trim()) { setStep(1); return setMessage('Add your name and email first.'); }
    setBusy(what); setMessage('');
    try { await fn(); } catch (e) { setMessage(e.message); }
    setBusy('');
  }

  // Roles with nothing in them are not sent to the server, so AI indexes count filled roles only.
  const filled = form.experience.filter((j) => Object.values(j).some((v) => v.trim()));
  const cv = toApi({ ...form, experience: filled });

  const apply = (changes) => {
    setHistory([...history, form]);
    const roles = filled.map((j) => ({ ...j, lines: split(j.bullets, '\n') }));
    let { summary } = form;
    for (const c of changes) {
      const all = /^experience\.(\d+)\.bullets$/.exec(c.path);
      if (all) { roles[all[1]].lines = c.after.split('\n'); continue; }
      const m = /^experience\.(\d+)\.bullets\.(\d+)$/.exec(c.path);
      if (m) roles[m[1]].lines[m[2]] = c.after; else summary = c.after;
    }
    update({ ...form, summary, experience: form.experience.map((j) => {
      const at = filled.indexOf(j);
      return at < 0 ? j : { ...j, bullets: roles[at].lines.join('\n') };
    }) });
  };
  const undo = () => { update(history[history.length - 1]); setHistory(history.slice(0, -1)); };

  const save = () => run('save', async () => {
    const json = { id: form.id, template: form.template, name: `${form.name.trim()} CV${form.target ? ` - ${form.target}` : ''}`, form };
    let out;
    try { out = await api('/documents/cv', { json }); } catch (e) {
      if (e.message !== 'Document not found.') throw e;
      out = await api('/documents/cv', { json: { ...json, id: undefined } }); // it was deleted
    }
    update({ ...form, id: out.id });
    setMessage('Saved to My Documents.');
  });

  const download = () => run('pdf', async () => {
    saveFile(await apiFile('/pdf', { json: { ...cv, template: form.template } }), `${form.name.trim()} CV.pdf`);
  });

  const startNew = () => {
    if (!window.confirm('Start a new CV? Save this one first if you want to keep it.')) return;
    update({ ...empty, email: user.email || '' });
    setStep(0); setHistory([]); setWantsReview(null); setMessage('');
  };

  const freelance = form.type === 'freelance';
  return (
    <div className="wrap grid items-start gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">CV Builder</h1>
          <button type="button" className="link" onClick={startNew}>New CV</button>
        </div>
        <nav aria-label="Steps" className="flex gap-2 overflow-x-auto pb-1">
          {STEPS.map((label, i) => (
            <button key={label} type="button" aria-current={step === i ? 'step' : undefined} onClick={() => setStep(i)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ${step === i ? 'bg-brand-gradient text-white' : 'bg-white/5 text-slate-400 hover:text-white'}`}>
              {i + 1}. {label}
            </button>
          ))}
        </nav>

        <section className="card space-y-4">
          <h2 className="text-xl font-bold">{step === 2 && freelance ? 'Projects' : STEPS[step]}</h2>

          {step === 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {[['professional', 'Professional CV', 'For jobs and internships. Highlights roles and education.'],
                ['freelance', 'Freelancing CV', 'For client work. Highlights projects and skills.']].map(([value, label, about]) => (
                <button key={value} type="button" aria-pressed={form.type === value} onClick={() => { update({ ...form, type: value }); setStep(1); }}
                  className={`rounded-xl border p-4 text-left transition hover:-translate-y-0.5 ${form.type === value ? 'border-brand-cyan bg-brand-blue/10' : 'border-white/10'}`}>
                  <span className="block font-semibold text-white">{label}</span>
                  <span className="mt-1 block text-sm text-slate-400">{about}</span>
                </button>
              ))}
            </div>
          )}

          {step === 1 && <>
            <div className="grid gap-4 sm:grid-cols-2">
              {field('name', 'Full name *', { autoComplete: 'name' })}
              {field('email', 'Email *', { type: 'email', autoComplete: 'email' })}
              {field('phone', 'Phone', { type: 'tel' })}
              {field('location', 'Town')}
              {field('link', 'Portfolio or LinkedIn')}
              {field('target', 'Job you want')}
            </div>
            <label className="label">Summary
              <textarea className="input" rows={4} placeholder="Two or three lines about you and the work you want" value={form.summary} onChange={set('summary')} />
            </label>
          </>}

          {step === 2 && <>
            {form.experience.map((j, i) => (
              <div key={i} className="space-y-3 rounded-xl border border-white/10 p-4">
                {rowHead('experience', i, freelance ? 'Project' : 'Role')}
                <div className="grid gap-3 sm:grid-cols-2">
                  {rowField('experience', i, 'title', freelance ? 'Project name' : 'Job title')}
                  {rowField('experience', i, 'company', freelance ? 'Client' : 'Employer')}
                  {rowField('experience', i, 'dates', 'Dates')}
                </div>
                <label className="label">What you did (one point per line)
                  <textarea className="input" rows={4} value={j.bullets} onChange={setRow('experience', i, 'bullets')} />
                </label>
              </div>
            ))}
            <button type="button" className="btn-ghost w-full" onClick={() => addRow('experience', job)}>+ Add another</button>
          </>}

          {step === 3 && <>
            {form.education.map((_, i) => (
              <div key={i} className="space-y-3 rounded-xl border border-white/10 p-4">
                {rowHead('education', i, 'Course')}
                <div className="grid gap-3 sm:grid-cols-2">
                  {rowField('education', i, 'course', 'Course')}
                  {rowField('education', i, 'school', 'School')}
                  {rowField('education', i, 'dates', 'Dates')}
                </div>
              </div>
            ))}
            <button type="button" className="btn-ghost w-full" onClick={() => addRow('education', school)}>+ Add another</button>
          </>}

          {step === 4 && <>
            {field('skills', 'Skills, separated by commas', { placeholder: 'Customer care, Excel, Networking' })}
            <label className="label">Certifications (one per line)
              <textarea className="input" rows={3} value={form.certifications} onChange={set('certifications')} />
            </label>
          </>}

          {step === 5 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {Object.entries(TEMPLATES).map(([value, t]) => (
                <button key={value} type="button" aria-pressed={form.template === value} onClick={() => update({ ...form, template: value })}
                  className={`rounded-xl border p-4 text-left ${form.template === value ? 'border-brand-cyan bg-brand-blue/10' : 'border-white/10'}`}>
                  <span className="block font-semibold text-white">{t.name}</span>
                  <span className="mt-1 block text-sm text-slate-400">{t.about}</span>
                </button>
              ))}
            </div>
          )}

          {step === 6 && <>
            <p className="font-semibold text-white">Would you like AI to review and improve your CV before downloading?</p>
            <div className="flex flex-wrap gap-3">
              <button type="button" className={wantsReview ? 'btn-primary' : 'btn-ghost'} onClick={() => setWantsReview(true)}>Yes, review it</button>
              <button type="button" className={wantsReview === false ? 'btn-primary' : 'btn-ghost'} onClick={() => setWantsReview(false)}>No, keep my wording</button>
            </div>
            {wantsReview && <Review form={{ ...form, experience: filled }} cv={cv} onApply={apply} onUndo={undo} canUndo={history.length > 0} />}
            <div className="flex flex-wrap gap-3 border-t border-white/10 pt-4">
              <button type="button" className="btn-primary" onClick={download} disabled={Boolean(busy)}>{busy === 'pdf' ? 'Preparing...' : 'Download PDF'}</button>
              <button type="button" className="btn-ghost" onClick={save} disabled={Boolean(busy)}>{busy === 'save' ? 'Saving...' : 'Save to My Documents'}</button>
            </div>
          </>}

          {message && <p role="status" className="rounded-lg bg-amber-400/10 p-3 text-sm text-amber-300">{message}</p>}

          <div className="flex justify-between border-t border-white/10 pt-4">
            <button type="button" className="btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
            {step < STEPS.length - 1 && <button type="button" className="btn-primary" onClick={() => setStep(step + 1)}>Next</button>}
          </div>
        </section>
      </div>

      <aside className="min-w-0 lg:sticky lg:top-20">
        <h2 className="mb-2 text-sm font-semibold uppercase tracking-widest text-slate-400">Preview</h2>
        <Preview cv={toApi(form)} template={form.template} />
      </aside>
    </div>
  );
}
