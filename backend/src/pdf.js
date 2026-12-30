import PDFDocument from 'pdfkit';

// Every template is one column with standard headings, so screening software can read it. Latin characters only.
export const TEMPLATES = {
  classic: { font: 'Times-Roman', bold: 'Times-Bold', accent: '#111111', rule: true, center: true },
  modern: { font: 'Helvetica', bold: 'Helvetica-Bold', accent: '#1a2a63', rule: true },
  minimal: { font: 'Helvetica', bold: 'Helvetica-Bold', accent: '#555555' },
  accent: { font: 'Helvetica', bold: 'Helvetica-Bold', accent: '#5b3fd6', band: true },
};

export function renderPdf(cv, out, template = 'modern') {
  const t = TEMPLATES[template] ?? TEMPLATES.modern;
  const doc = new PDFDocument({ size: 'A4', margin: 54, info: { Title: `${cv.name} CV` } });
  doc.pipe(out);
  const align = { align: t.center ? 'center' : 'left' };
  const heading = (label) => {
    doc.moveDown(0.8).font(t.bold).fontSize(12).fillColor(t.accent).text(label.toUpperCase());
    if (t.rule) doc.moveTo(54, doc.y + 1).lineTo(doc.page.width - 54, doc.y + 1).lineWidth(0.6).strokeColor(t.accent).stroke();
    doc.moveDown(0.3).font(t.font).fontSize(11).fillColor('#111111');
  };
  const contact = [cv.email, cv.phone, cv.location, cv.link].filter(Boolean).join('  |  ');
  if (t.band) {
    doc.rect(0, 0, doc.page.width, 110).fill(t.accent);
    doc.fillColor('#ffffff').font(t.bold).fontSize(24).text(cv.name, 54, 34);
    doc.font(t.font).fontSize(10).text(contact);
    doc.fillColor('#111111').y = 124;
  } else {
    doc.fillColor(t.accent).font(t.bold).fontSize(22).text(cv.name, align);
    doc.fillColor('#111111').font(t.font).fontSize(10).text(contact, align);
  }
  if (cv.summary) { heading('Summary'); doc.text(cv.summary); }
  if (cv.experience.length) {
    heading(cv.type === 'freelance' ? 'Selected work' : 'Experience');
    for (const j of cv.experience) {
      doc.font(t.bold).text([j.title, j.company].filter(Boolean).join(', '));
      doc.font(t.font);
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
