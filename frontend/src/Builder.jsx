import React, { useState } from 'react';
import { authClient, API } from './neon.js';
import Preview from './Preview.jsx';

const job = () => ({ title: '', company: '', dates: '', bullets: '' });
const school = () => ({ course: '', school: '', dates: '' });
const empty = { type: 'professional', name: '', email: '', phone: '', location: '', link: '', target: '',
  summary: '', experience: [job()], education: [school()], skills: '', certifications: '' };

const split = (s, by) => s.split(by).map((x) => x.trim()).filter(Boolean);
const toApi = (f) => ({ ...f, skills: split(f.skills, ','), certifications: split(f.certifications, '\n'),
  experience: f.experience.map((j) => ({ ...j, bullets: split(j.bullets, '\n') })) });

function load(key) {
  try { return { ...empty, ...JSON.parse(localStorage.getItem(key)) }; } catch { return empty; }
}

const STEPS = ['About you', 'Experience', 'Education', 'Skills', 'Review'];

export default function Builder({ user }) {
  const key = `cv-draft-${user.id}`;
  const [form, setForm] = useState(() => {
    const draft = load(key);
    return { ...draft, email: draft.email || user.email || '' };
  });
  const [step, setStep] = useState(0);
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

  async function call(path) {
    const { data } = await authClient.getSession();
    const res = await fetch(`${API}${path}`, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.session?.token}` },
      body: JSON.stringify(toApi(form)) });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Request failed.');
    return res;
  }

  async function run(what, fn) {
    if (!form.name.trim() || !form.email.trim()) { setStep(0); return setMessage('Add your name and email first.'); }
    setBusy(what); setMessage('');
    try { await fn(); } catch (e) { setMessage(e.message); }
    setBusy('');
  }

  const improve = () => run('ai', async () => {
    const { cv, keptOriginal } = await (await call('/api/generate')).json();
    update({ ...form, summary: cv.summary,
      experience: form.experience.filter((j) => Object.values(j).some((v) => v.trim()))
        .map((j, i) => ({ ...j, bullets: cv.experience[i]?.bullets.join('\n') ?? j.bullets })) });
    setMessage(keptOriginal ? 'Done. Some of your own wording was kept. Please read it.' : 'Done. Please read the new wording.');
  });

  const download = () => run('pdf', async () => {
    const url = URL.createObjectURL(await (await call('/api/pdf')).blob());
    Object.assign(document.createElement('a'), { href: url, download: 'cv.pdf' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  const freelance = form.type === 'freelance';
  return (
    <div className="wrap grid items-start gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <nav aria-label="Steps" className="flex gap-2 overflow-x-auto pb-1">
          {STEPS.map((label, i) => (
            <button key={label} type="button" aria-current={step === i ? 'step' : undefined} onClick={() => setStep(i)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm font-medium transition ${step === i ? 'bg-brand-gradient text-white' : 'bg-white/5 text-slate-400 hover:text-white'}`}>
              {i + 1}. {label}
            </button>
          ))}
        </nav>

        <section className="card space-y-4">
          <h2 className="text-xl font-bold">{step === 1 && freelance ? 'Projects' : STEPS[step]}</h2>

          {step === 0 && <>
            <label className="label">CV type
              <select className="input" value={form.type} onChange={set('type')}>
                <option value="professional">Professional CV</option>
                <option value="freelance">Freelancing CV</option>
              </select>
            </label>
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

          {step === 1 && <>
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

          {step === 2 && <>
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

          {step === 3 && <>
            {field('skills', 'Skills, separated by commas', { placeholder: 'Customer care, Excel, Networking' })}
            <label className="label">Certifications (one per line)
              <textarea className="input" rows={3} value={form.certifications} onChange={set('certifications')} />
            </label>
          </>}

          {step === 4 && <>
            <p className="text-sm text-slate-400">Check the preview, let AI tighten your wording if you like, then download. AI changes replace your summary and points, so read them.</p>
            <div className="flex flex-wrap gap-3">
              <button className="btn-ghost" onClick={improve} disabled={Boolean(busy)}>{busy === 'ai' ? 'Writing...' : 'Improve with AI'}</button>
              <button className="btn-primary" onClick={download} disabled={Boolean(busy)}>{busy === 'pdf' ? 'Preparing...' : 'Download PDF'}</button>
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
        <Preview cv={toApi(form)} />
      </aside>
    </div>
  );
}
