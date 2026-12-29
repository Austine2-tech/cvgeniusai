import React from 'react';

const has = (row, keys) => keys.some((k) => row[k]?.length);
const join = (...parts) => parts.filter(Boolean).join(', ');

function Section({ title, children }) {
  return (
    <section className="mt-5">
      <h4 className="mb-1.5 border-b border-slate-300 pb-1 text-xs font-bold uppercase tracking-wider text-navy-700">{title}</h4>
      {children}
    </section>
  );
}

// Mirrors the section order of the PDF.
export default function Preview({ cv }) {
  const work = cv.experience.filter((j) => has(j, ['title', 'company', 'dates', 'bullets']));
  const education = cv.education.filter((e) => has(e, ['course', 'school', 'dates']));
  return (
    <div className="min-h-[28rem] break-words rounded-xl bg-white p-6 text-sm leading-relaxed text-slate-800 shadow-2xl sm:p-8">
      <p className="font-display text-2xl font-bold text-slate-900">{cv.name || 'Your name'}</p>
      <p className="text-xs text-slate-500">{[cv.email, cv.phone, cv.location, cv.link].filter(Boolean).join('  |  ') || 'Your contact details'}</p>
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
  );
}
