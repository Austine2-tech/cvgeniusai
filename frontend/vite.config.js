import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 5173 },
  // Prepare the PDF libraries at start-up so the dev server does not reload the page when they are first opened.
  optimizeDeps: { include: ['@neslinesli93/qpdf-wasm', 'pdfjs-dist', 'pdf-lib', '@embedpdf/pdfium', 'docx', 'mammoth'] },
});
