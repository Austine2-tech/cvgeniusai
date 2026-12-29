// All PDF work happens in the browser: files are never uploaded.
import createQpdf from '@neslinesli93/qpdf-wasm';
import wasmUrl from '@neslinesli93/qpdf-wasm/dist/qpdf.wasm?url';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument } from 'pdf-lib';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const LOCKED = 'This PDF is password protected. Use Remove password first.';
const DAMAGED = 'This file could not be processed. It may be damaged or not a PDF.';

// Opens with pdf.js just long enough to count pages. Its errors say reliably whether a password is needed.
async function probe(bytes, password) {
  const task = openForRender(bytes, password);
  try {
    return { pages: (await task.promise).numPages };
  } catch (err) {
    return { error: err.name === 'PasswordException' ? 'password' : 'damaged' };
  } finally {
    await task.destroy();
  }
}

async function output(args, inputs) {
  const module = await createQpdf({ locateFile: () => wasmUrl, noInitialRun: true });
  inputs.forEach((bytes, i) => module.FS.writeFile(`/in${i}.pdf`, bytes));
  let code;
  try { code = module.callMain(args); } catch (err) { code = err.status ?? 2; }
  // 0 = fine, 3 = fine with warnings
  if (code === 0 || code === 3) return module.FS.readFile('/out.pdf');
  for (const bytes of inputs) {
    if ((await probe(bytes)).error === 'password') throw new Error(LOCKED);
  }
  throw new Error(DAMAGED);
}

export async function pageCount(bytes) {
  const { pages, error } = await probe(bytes);
  if (error) throw new Error(error === 'password' ? LOCKED : DAMAGED);
  return pages;
}

export async function unlock(bytes, password) {
  const { error } = await probe(bytes);
  if (!error) throw new Error('This PDF opens without a password, so there is nothing to remove.');
  if (error === 'damaged') throw new Error(DAMAGED);
  if ((await probe(bytes, password)).error === 'password') throw new Error('That password is not correct.');
  return output([`--password=${password}`, '--decrypt', '/in0.pdf', '/out.pdf'], [bytes]);
}

export const merge = (files) =>
  output(['--empty', '--pages', ...files.flatMap((_, i) => [`/in${i}.pdf`, '1-z']), '--', '/out.pdf'], files);

export const extract = (bytes, range) =>
  output(['/in0.pdf', '--pages', '.', range, '--', '/out.pdf'], [bytes]);

export const compressLight = (bytes) =>
  output(['--object-streams=generate', '--recompress-flate', '--compression-level=9', '/in0.pdf', '/out.pdf'], [bytes]);

// Returns a task whose promise resolves to a pdf.js document. Call task.destroy() when done.
export const openForRender = (bytes, password) => pdfjs.getDocument({ data: bytes.slice(), password, isEvalSupported: false });

// Turns every page into a picture. Smaller for scans, but text can no longer be selected.
export async function compressStrong(bytes) {
  const task = openForRender(bytes);
  try {
    const source = await task.promise;
    const result = await PDFDocument.create();
    for (let n = 1; n <= source.numPages; n += 1) {
      const page = await source.getPage(n);
      const size = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.65));
      const image = await result.embedJpg(await blob.arrayBuffer());
      result.addPage([size.width, size.height]).drawImage(image, { x: 0, y: 0, width: size.width, height: size.height });
    }
    return await result.save();
  } finally {
    await task.destroy();
  }
}
