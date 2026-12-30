import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';

export const MARK = 'Designed by GazaDev';

// Faint text in the bottom-right corner of every page, as the reader sees it (rotation included).
export async function watermark(bytes) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false });
  const font = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const size = 11;
  const width = font.widthOfTextAtSize(MARK, size);
  for (const page of pdf.getPages()) {
    const box = page.getCropBox();
    const angle = ((page.getRotation().angle % 360) + 360) % 360;
    const sideways = angle === 90 || angle === 270;
    const shown = { w: sideways ? box.height : box.width, h: sideways ? box.width : box.height };
    const u = Math.max(4, shown.w - width - 18);
    const v = 14; // distance from the visible bottom edge
    const at = { 0: [u, v], 90: [box.width - v, u], 180: [box.width - u, box.height - v], 270: [v, box.height - u] }[angle] ?? [u, v];
    page.drawText(MARK, { x: box.x + at[0], y: box.y + at[1], size, font, color: rgb(0.35, 0.35, 0.45), opacity: 0.5, rotate: degrees(angle) });
  }
  return pdf.save();
}

export async function inspectPdf(bytes) {
  const pdf = await PDFDocument.load(bytes, { updateMetadata: false }); // throws on encrypted or damaged files
  return pdf.getPageCount();
}
