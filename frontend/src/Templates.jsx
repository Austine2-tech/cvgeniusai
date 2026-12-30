import React from 'react';
import Preview from './Preview.jsx';
import { TEMPLATES } from './templates.js';

const SAMPLE = { type: 'professional', name: 'Amina Wanjiru', email: 'amina@example.com', phone: '0700 000 000', location: 'Nairobi', link: '',
  summary: 'IT support technician who enjoys helping people get back to work.',
  experience: [{ title: 'Support technician', company: 'Sample Ltd', dates: '2024 to 2026', bullets: ['Set up computers for new staff', 'Fixed network and printer faults'] }],
  education: [{ course: 'Diploma in IT', school: 'Sample College', dates: '2023' }], skills: ['Networking', 'Windows', 'Customer care'], certifications: [] };

export default function Templates({ use }) {
  return (
    <div className="wrap py-8">
      <h1 className="text-3xl font-extrabold">CV Templates</h1>
      <p className="mt-1 text-slate-400">All are single-column so screening software can read them. You can switch at any time.</p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {Object.entries(TEMPLATES).map(([key, t]) => (
          <article key={key} className="card flex animate-rise flex-col gap-3 !p-4">
            <div aria-hidden="true" className="h-64 overflow-hidden rounded-xl">
              <div className="w-[200%] origin-top-left scale-50"><Preview cv={SAMPLE} template={key} /></div>
            </div>
            <h2 className="font-bold">{t.name}</h2>
            <p className="flex-1 text-sm text-slate-400">{t.about}</p>
            <button type="button" className="btn-primary" onClick={() => use(key)}>Use {t.name}</button>
          </article>
        ))}
      </div>
    </div>
  );
}
