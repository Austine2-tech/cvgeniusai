import React from 'react';
import { TEMPLATES } from './templates.js';

const has = (row, keys) => keys.some((k) => row[k]?.length);
const join = (...parts) => parts.filter(Boolean).join(', ');

// Mirrors the section order and style of the PDF.
export default function Preview({ cv, template = 'modern' }) {
  const t = TEMPLATES[template] || TEMPLATES.modern;
  const band = t.head === 'band';
  const work = cv.experience.filter((j) => has(j, ['title', 'company', 'dates', 'bullets']));
  const education = cv.education.filter((e) => has(e, ['course', 'school', 'dates']));
  const Section = ({ title, children }) => (
    <section className="mt-5">
      <h4 className={`mb-1.5 pb-1 text-xs font-bold uppercase tracking-wider ${t.title}`}>{title}</h4>
      {children}
    </section>
  );
  return (
    <div className={`min-h-[28rem] overflow-hidden break-words rounded-xl bg-white text-sm leading-relaxed text-slate-800 shadow-2xl ${t.body}`}>
      <div className={band ? 'bg-violet-700 px-6 py-5 text-white sm:px-8' : `px-6 pt-6 sm:px-8 sm:pt-8 ${t.head}`}>
        <p className={`text-2xl font-bold ${band ? '' : t.accent}`}>{cv.name || 'Your name'}</p>
        <p className={`text-xs ${band ? 'text-violet-100' : 'text-slate-500'}`}>{[cv.email, cv.phone, cv.location, cv.link].filter(Boolean).join('  |  ') || 'Your contact details'}</p>
      </div>
      <div className="px-6 pb-8 sm:px-8">
        {cv.summary && <Section title="Summary"><p className="whitespace-pre-line">{cv.summary}</p></Section>}
        {work.length > 0 && (
          <Section title={cv.type === 'freelance' ? 'Selected work' : 'Experience'}>
            {work.map((j, i) => (
              <div key={i} className="mb-3">
                <p className="font-semibold">{join(j.title, j.company)}</p>
                <p className="text-xs text-slate-500">{j.dates}</p>
                <ul className="ml-4 list-disc">{j.bullets.map((b, n) => <li key={n}>{b}</li>)}</ul>
              </div>
            ))}
          </Section>
        )}
        {education.length > 0 && <Section title="Education">{education.map((e, i) => <p key={i}>{join(e.course, e.school, e.dates)}</p>)}</Section>}
        {cv.skills.length > 0 && <Section title="Skills"><p>{cv.skills.join(', ')}</p></Section>}
        {cv.certifications.length > 0 && <Section title="Certifications"><ul className="ml-4 list-disc">{cv.certifications.map((c, i) => <li key={i}>{c}</li>)}</ul></Section>}
      </div>
    </div>
  );
}
