// Adds new content on top of pages, and rearranges pages (pdf-lib).
import { PDFDocument, StandardFonts, rgb, degrees, BlendMode, PDFName, PDFString, PDFHexString } from 'pdf-lib';

const colour = ([r, g, b]) => rgb(r / 255, g / 255, b / 255);
const fontFor = ({ family = 'sans', bold, italic }) => {
  if (family === 'serif') return bold && italic ? StandardFonts.TimesRomanBoldItalic : bold ? StandardFonts.TimesRomanBold : italic ? StandardFonts.TimesRomanItalic : StandardFonts.TimesRoman;
  const base = family === 'mono' ? 'Courier' : 'Helvetica';
  return base + (bold && italic ? '-BoldOblique' : bold ? '-Bold' : italic ? '-Oblique' : '');
};

/**
 * items use PDF coordinates. Text and images start at their bottom-left corner as seen on screen.
 * Other shapes have two corners a and b.
 */
export async function addItems(bytes, index, items) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const page = pdf.getPage(index);
  const angle = ((page.getRotation().angle % 360) + 360) % 360;
  for (const item of items) {
    const color = colour(item.color || [0, 0, 0]);
    const box = item.a && item.b && { x: Math.min(item.a[0], item.b[0]), y: Math.min(item.a[1], item.b[1]),
      width: Math.abs(item.a[0] - item.b[0]), height: Math.abs(item.a[1] - item.b[1]) };
    // A horizontal line (as seen on screen) a fraction of the way up the box.
    const across = (f) => {
      const { x, y, width: w, height: h } = box;
      if (angle === 90) return [{ x: x + w * (1 - f), y }, { x: x + w * (1 - f), y: y + h }];
      if (angle === 270) return [{ x: x + w * f, y }, { x: x + w * f, y: y + h }];
      const at = angle === 180 ? y + h * (1 - f) : y + h * f;
      return [{ x, y: at }, { x: x + w, y: at }];
    };
    const line = (f) => { const [start, end] = across(f); page.drawLine({ start, end, thickness: 1.2, color }); };
    switch (item.type) {
      case 'text': {
        const font = await pdf.embedFont(fontFor(item));
        try {
          page.drawText(item.text, { x: item.x, y: item.y, size: item.size, lineHeight: item.size * 1.2, font, color, rotate: degrees(angle) });
        } catch {
          throw new Error('Added text can use Latin letters, numbers and common symbols only.');
        }
        break;
      }
      case 'image': {
        const image = item.mime === 'image/png' ? await pdf.embedPng(item.data) : await pdf.embedJpg(item.data);
        page.drawImage(image, { x: item.x, y: item.y, width: item.width, height: item.width * image.height / image.width, rotate: degrees(angle) });
        break;
      }
      case 'rect': page.drawRectangle({ ...box, borderColor: color, borderWidth: 1.5 }); break;
      case 'ellipse': page.drawEllipse({ x: box.x + box.width / 2, y: box.y + box.height / 2, xScale: box.width / 2, yScale: box.height / 2, borderColor: color, borderWidth: 1.5 }); break;
      case 'line': page.drawLine({ start: { x: item.a[0], y: item.a[1] }, end: { x: item.b[0], y: item.b[1] }, thickness: 1.5, color }); break;
      case 'highlight': page.drawRectangle({ ...box, color: rgb(1, 0.9, 0.2), opacity: 0.45, blendMode: BlendMode.Multiply }); break;
      case 'underline': line(0.08); break;
      case 'strike': line(0.5); break;
      case 'whiteout': page.drawRectangle({ ...box, color: rgb(1, 1, 1) }); break;
      case 'draw':
        for (let i = 1; i < item.points.length; i += 1) {
          const [a, b] = [item.points[i - 1], item.points[i]];
          page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: 1.8, color, lineCap: 1 });
        }
        break;
      case 'note': {
        // Its own icon, so every viewer (including the preview) shows the comment's position.
        const icon = pdf.context.register(pdf.context.stream('1 0.85 0.2 rg 0 0 20 20 re f 0.2 0.15 0 RG 1.5 w 4 14 m 16 14 l 4 10 m 16 10 l 4 6 m 11 6 l S',
          { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 20, 20] }));
        const note = pdf.context.obj({ Type: 'Annot', Subtype: 'Text', Name: 'Comment', Rect: [item.x, item.y, item.x + 20, item.y + 20], AP: { N: icon }, F: 4,
          Contents: PDFHexString.fromText(item.text), T: PDFString.of('GazaDev PDF'), C: [1, 0.85, 0.2], Open: false });
        const annots = page.node.Annots() ?? pdf.context.obj([]);
        annots.push(pdf.context.register(note));
        page.node.set(PDFName.of('Annots'), annots);
        break;
      }
      default: break;
    }
  }
  return pdf.save();
}

/** plan: [{ from: pageIndex | null (blank page), rotate: extra degrees }] */
export async function arrange(bytes, plan) {
  if (!plan.length) throw new Error('A PDF needs at least one page.');
  const source = await PDFDocument.load(bytes, { updateMetadata: false });
  const out = await PDFDocument.create();
  const copies = await out.copyPages(source, plan.filter((p) => p.from !== null).map((p) => p.from));
  const last = source.getPage(source.getPageCount() - 1).getSize();
  let next = 0;
  for (const step of plan) {
    if (step.from === null) { out.addPage([last.width, last.height]); continue; }
    const page = out.addPage(copies[next++]);
    if (step.rotate) page.setRotation(degrees((page.getRotation().angle + step.rotate) % 360));
  }
  return out.save();
}
