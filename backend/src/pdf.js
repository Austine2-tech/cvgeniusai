import PDFDocument from 'pdfkit';

// Single column, standard fonts: easy for applicant tracking systems to read. Latin characters only.
export function renderPdf(cv, out) {
  const doc = new PDFDocument({ size: 'A4', margin: 54, info: { Title: `${cv.name} CV` } });
  doc.pipe(out);
  const heading = (t) => {
    doc.moveDown(0.8).font('Helvetica-Bold').fontSize(12).fillColor('#1a2a63').text(t.toUpperCase());
    doc.moveDown(0.2).font('Helvetica').fontSize(11).fillColor('#111111');
  };
  doc.font('Helvetica-Bold').fontSize(22).text(cv.name);
  doc.font('Helvetica').fontSize(10).text([cv.email, cv.phone, cv.location, cv.link].filter(Boolean).join('  |  '));
  if (cv.summary) { heading('Summary'); doc.text(cv.summary); }
  if (cv.experience.length) {
    heading(cv.type === 'freelance' ? 'Selected work' : 'Experience');
    for (const j of cv.experience) {
      doc.font('Helvetica-Bold').text([j.title, j.company].filter(Boolean).join(', '));
      doc.font('Helvetica');
      if (j.dates) doc.text(j.dates);
      if (j.bullets.length) doc.list(j.bullets, { bulletRadius: 2, textIndent: 12 });
      doc.moveDown(0.4);
    }
  }
  if (cv.education.length) {
    heading('Education');
    for (const e of cv.education) doc.text([e.course, e.school, e.dates].filter(Boolean).join(', '));
  }
  if (cv.skills.length) { heading('Skills'); doc.text(cv.skills.join(', ')); }
  if (cv.certifications.length) { heading('Certifications'); doc.list(cv.certifications, { bulletRadius: 2 }); }
  doc.end();
}
