import React from 'react';
import { useState } from 'react';
import { authClient, API } from './neon.js';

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

export default function Builder({ userId }) {
  const key = `cv-draft-${userId}`;
  const [form, setForm] = useState(() => load(key));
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
    <label className="block text-sm">{label}
      <input className="input mt-1" value={form[name]} onChange={set(name)} {...props} />
    </label>
  );
  const rowField = (group, i, name, label) => (
    <input className="input" aria-label={label} placeholder={label} value={form[group][i][name]} onChange={setRow(group, i, name)} />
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
    if (!form.name.trim() || !form.email.trim()) return setMessage('Name and email are required.');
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

  return (
    <div className="space-y-4">
      <section className="card">
        <h2 className="font-display font-bold">About you</h2>
        <select className="input" aria-label="CV type" value={form.type} onChange={set('type')}>
          <option value="professional">Professional CV</option>
          <option value="freelance">Freelancing CV</option>
        </select>
        {field('name', 'Full name *')}
        {field('email', 'Email *', { type: 'email' })}
        {field('phone', 'Phone')}
        {field('location', 'Town')}
        {field('link', 'Portfolio or LinkedIn')}
        {field('target', 'Job you want')}
        <label className="block text-sm">Summary
          <textarea className="input mt-1" rows={3} value={form.summary} onChange={set('summary')} />
        </label>
      </section>

      <section className="card">
        <h2 className="font-display font-bold">{form.type === 'freelance' ? 'Projects' : 'Work experience'}</h2>
        {form.experience.map((j, i) => (
          <div key={i} className="space-y-2 border-b border-navy-700 pb-3">
            {rowField('experience', i, 'title', form.type === 'freelance' ? 'Project' : 'Job title')}
            {rowField('experience', i, 'company', form.type === 'freelance' ? 'Client' : 'Employer')}
            {rowField('experience', i, 'dates', 'Dates')}
            <textarea className="input" rows={3} aria-label="What you did" placeholder="What you did, one point per line"
              value={j.bullets} onChange={setRow('experience', i, 'bullets')} />
          </div>
        ))}
        <button type="button" className="link text-sm" onClick={() => update({ ...form, experience: [...form.experience, job()] })}>+ Add another</button>
      </section>

      <section className="card">
        <h2 className="font-display font-bold">Education</h2>
        {form.education.map((_, i) => (
          <div key={i} className="space-y-2">
            {rowField('education', i, 'course', 'Course')}
            {rowField('education', i, 'school', 'School')}
            {rowField('education', i, 'dates', 'Dates')}
          </div>
        ))}
        <button type="button" className="link text-sm" onClick={() => update({ ...form, education: [...form.education, school()] })}>+ Add another</button>
      </section>

      <section className="card">
        <h2 className="font-display font-bold">Skills</h2>
        {field('skills', 'Skills, separated by commas')}
        <label className="block text-sm">Certifications, one per line
          <textarea className="input mt-1" rows={2} value={form.certifications} onChange={set('certifications')} />
        </label>
      </section>

      {message && <p role="alert" className="text-amber-300">{message}</p>}
      <div className="flex flex-wrap gap-3">
        <button className="btn" onClick={improve} disabled={Boolean(busy)}>{busy === 'ai' ? 'Writing...' : 'Improve with AI'}</button>
        <button className="btn" onClick={download} disabled={Boolean(busy)}>{busy === 'pdf' ? 'Preparing...' : 'Download PDF'}</button>
      </div>
    </div>
  );
}
