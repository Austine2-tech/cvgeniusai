// Conversions that run in the browser. Word conversion keeps the text and basic structure, not the exact design.
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { openForRender } from '../pdfEngine.js';

async function pdfLines(bytes) {
  const task = openForRender(bytes);
  try {
    const doc = await task.promise;
    const pages = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const { items } = await (await doc.getPage(n)).getTextContent();
      const lines = [];
      for (const item of items) {
        if (!item.str) continue;
        const [, , , d, x, y] = item.transform;
        let line = lines.find((l) => Math.abs(l.y - y) < 2);
        if (!line) lines.push((line = { y, size: Math.abs(d), parts: [] }));
        line.parts.push([x, item.str]);
      }
      pages.push(lines.sort((a, b) => b.y - a.y).map((l) => ({ size: l.size, text: l.parts.sort((a, b) => a[0] - b[0]).map((p) => p[1]).join('').trimEnd() })));
    }
    if (!pages.some((p) => p.some((l) => l.text.trim()))) throw new Error('This PDF has no selectable text. It looks scanned, and OCR is not supported yet.');
    return pages;
  } finally { task.destroy().catch(() => {}); }
}

export const pdfToText = async (bytes) => new TextEncoder().encode((await pdfLines(bytes)).map((p) => p.map((l) => l.text).join('\n')).join('\n\n'));

export async function pdfToDocx(bytes) {
  const { Document, Packer, Paragraph, TextRun } = await import('docx');
  const pages = await pdfLines(bytes);
  const children = pages.flatMap((lines, p) => lines.map((l, i) => new Paragraph({
    pageBreakBefore: p > 0 && i === 0, children: [new TextRun({ text: l.text, size: Math.max(16, Math.round(l.size * 2)) })] })));
  return new Uint8Array(await (await Packer.toBlob(new Document({ sections: [{ children }] }))).arrayBuffer());
}

// blocks: [{ text, size, bold, bullet }]
export async function textToPdf(blocks) {
  const pdf = await PDFDocument.create();
  const fonts = [await pdf.embedFont(StandardFonts.Helvetica), await pdf.embedFont(StandardFonts.HelveticaBold)];
  const [width, height, margin] = [595.28, 841.89, 56];
  let page = pdf.addPage([width, height]);
  let y = height - margin;
  for (const block of blocks) {
    const size = block.size || 11;
    const font = fonts[block.bold ? 1 : 0];
    const indent = block.bullet ? 14 : 0;
    const known = new Set(font.getCharacterSet());
    const clean = [...block.text.replace(/\t/g, '    ')].map((c) => (c === '\n' || known.has(c.codePointAt(0)) ? c : '?')).join('');
    for (const part of clean.split('\n')) {
      const lines = [''];
      for (let word of part.split(' ')) {
        const tried = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
        if (font.widthOfTextAtSize(tried, size) <= width - 2 * margin - indent) { lines[lines.length - 1] = tried; continue; }
        if (lines[lines.length - 1]) lines.push('');
        while (font.widthOfTextAtSize(word, size) > width - 2 * margin - indent) { // very long words
          let cut = word.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(word.slice(0, cut), size) > width - 2 * margin - indent) cut -= 1;
          lines[lines.length - 1] = word.slice(0, cut); lines.push('');
          word = word.slice(cut);
        }
        lines[lines.length - 1] = word;
      }
      for (const [i, line] of lines.entries()) {
        if (y - size < margin) { page = pdf.addPage([width, height]); y = height - margin; }
        y -= size * 1.35;
        if (block.bullet && i === 0) page.drawText('•', { x: margin + 2, y, size, font });
        page.drawText(line, { x: margin + indent, y, size, font, color: rgb(0.05, 0.05, 0.08) });
      }
    }
    y -= size * 0.5;
  }
  return pdf.save();
}

export async function docxToPdf(bytes) {
  const mammoth = (await import('mammoth')).default;
  const { value } = await mammoth.convertToHtml({ arrayBuffer: bytes.slice().buffer });
  const dom = new DOMParser().parseFromString(value, 'text/html'); // parsed only, never inserted into the page
  const blocks = [...dom.body.querySelectorAll('h1,h2,h3,h4,p,li,tr')]
    .filter((el) => !(el.tagName === 'P' && el.closest('li,tr')))
    .map((el) => ({
      text: el.tagName === 'TR' ? [...el.children].map((c) => c.textContent.trim()).join('   |   ') : el.textContent,
      size: { H1: 20, H2: 16, H3: 13, H4: 12 }[el.tagName] || 11,
      bold: /^H\d$/.test(el.tagName), bullet: el.tagName === 'LI',
    }))
    .filter((b) => b.text.trim());
  if (!blocks.length) throw new Error('No text was found in that Word file.');
  return textToPdf(blocks);
}

export async function imagesToPdf(files) {
  const pdf = await PDFDocument.create();
  for (const f of files) {
    const image = f.bytes[0] === 0x89 ? await pdf.embedPng(f.bytes) : await pdf.embedJpg(f.bytes);
    const scale = Math.min(1, 595 / image.width, 842 / image.height);
    pdf.addPage([image.width * scale, image.height * scale]).drawImage(image, { x: 0, y: 0, width: image.width * scale, height: image.height * scale });
  }
  return pdf.save();
}

export async function pdfToImages(bytes) {
  const task = openForRender(bytes);
  try {
    const doc = await task.promise;
    if (doc.numPages > 30) throw new Error('Picture export works for up to 30 pages.');
    const out = [];
    for (let n = 1; n <= doc.numPages; n += 1) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height });
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      out.push(new Uint8Array(await blob.arrayBuffer()));
    }
    return out;
  } finally { task.destroy().catch(() => {}); }
}
