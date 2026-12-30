// One upload rule for PDF Studio: any supported document, up to 10 MB,
// converted in the browser so the download is always a PDF.
import * as c from './convert.js';
import { merge } from '../pdfEngine.js';

export const MAX_UPLOAD_BYTES = 10 * 1048576;
export const MAX_UPLOAD_LABEL = '10 MB';
export const DOCUMENT_ACCEPT = [
  '.pdf', '.docx', '.txt', '.md', '.csv', '.tsv', '.log', '.json', '.xml',
  '.html', '.htm', '.rtf', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.bmp',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain', 'text/csv', 'text/html', 'image/png', 'image/jpeg',
  'image/gif', 'image/webp', 'image/bmp',
].join(',');

const TEXT_EXT = new Set(['txt', 'md', 'csv', 'tsv', 'log', 'json', 'xml']);
const IMAGE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp']);

export const uploadBaseName = (name) => name.replace(/\.[^.]+$/, '') || 'document';
const extension = (name) => (name.split('.').pop() || '').toLowerCase();

export function assertUploadSize(files) {
  for (const file of files) {
    if (!file.size) throw new Error(`"${file.name}" is empty. Choose a document with content.`);
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error(`"${file.name}" is larger than ${MAX_UPLOAD_LABEL}. Uploads must be ${MAX_UPLOAD_LABEL} or smaller.`);
    }
  }
}

async function imageToPngBytes(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(`"${file.name}" could not be read as a picture.`));
      img.src = url;
    });
    const canvas = Object.assign(document.createElement('canvas'), {
      width: image.naturalWidth, height: image.naturalHeight,
    });
    canvas.getContext('2d').drawImage(image, 0, 0);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error(`"${file.name}" could not be converted to PDF.`);
    return new Uint8Array(await blob.arrayBuffer());
  } finally { URL.revokeObjectURL(url); }
}

const textBlocks = (text) => text.split('\n').map((line) => ({ text: line }));

function rtfToText(text) {
  return text
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'[0-9a-f]{2}/gi, '')
    .replace(/\\[a-z]+-?\d* ?/gi, '')
    .replace(/[{}]/g, '')
    .trim();
}

// Convert one uploaded document to PDF bytes. The returned name always ends
// in .pdf, whatever the uploaded file type was.
export async function documentToPdf(file) {
  assertUploadSize([file]);
  const ext = extension(file.name);
  const name = `${uploadBaseName(file.name)}.pdf`;
  const bytes = new Uint8Array(await file.arrayBuffer());

  if (ext === 'pdf' || file.type === 'application/pdf') {
    if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') {
      throw new Error(`"${file.name}" is not a readable PDF.`);
    }
    return { name, bytes };
  }
  if (ext === 'docx') return { name, bytes: await c.docxToPdf(bytes) };
  if (IMAGE_EXT.has(ext) || file.type.startsWith('image/')) {
    const png = ext === 'png' || ext === 'jpg' || ext === 'jpeg' ? bytes : await imageToPngBytes(file);
    return { name, bytes: await c.imagesToPdf([{ name: uploadBaseName(file.name), bytes: png }]) };
  }
  if (ext === 'html' || ext === 'htm' || file.type === 'text/html') {
    const dom = new DOMParser().parseFromString(new TextDecoder().decode(bytes), 'text/html');
    const text = dom.body?.innerText?.trim();
    if (!text) throw new Error(`No text was found in "${file.name}".`);
    return { name, bytes: await c.textToPdf(textBlocks(text)) };
  }
  if (ext === 'rtf') {
    const text = rtfToText(new TextDecoder().decode(bytes));
    if (!text) throw new Error(`No text was found in "${file.name}".`);
    return { name, bytes: await c.textToPdf(textBlocks(text)) };
  }
  if (TEXT_EXT.has(ext) || file.type.startsWith('text/') || file.type === 'application/json') {
    const text = new TextDecoder().decode(bytes);
    if (!text.trim()) throw new Error(`No text was found in "${file.name}".`);
    return { name, bytes: await c.textToPdf(textBlocks(text)) };
  }
  throw new Error(
    `"${file.name}" cannot be converted here yet. Upload a PDF, Word (.docx), text, CSV, HTML or picture file up to ${MAX_UPLOAD_LABEL}, or save it as PDF/DOCX first.`,
  );
}

// Several documents become one PDF, in the order chosen.
export async function documentsToPdf(files) {
  assertUploadSize(files);
  if (!files.length) throw new Error('Choose a document first.');
  const converted = [];
  for (const file of files) converted.push(await documentToPdf(file));
  if (converted.length === 1) return converted[0];
  return {
    name: `${uploadBaseName(files[0].name)}-combined.pdf`,
    bytes: await merge(converted.map((doc) => doc.bytes)),
  };
}
