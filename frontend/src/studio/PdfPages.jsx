import React, { useEffect, useRef, useState } from 'react';
import { openForRender } from '../pdfEngine.js';

export function usePdf(bytes) {
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!bytes) { setDoc(null); return undefined; }
    const task = openForRender(bytes);
    let stopped = false;
    setError('');
    task.promise.then((d) => { if (!stopped) setDoc(d); }, (e) => {
      if (!stopped) setError(e.name === 'PasswordException' ? 'This PDF is password protected. Use the Remove password tab first.' : 'This file could not be opened.');
    });
    return () => { stopped = true; setTimeout(() => task.destroy().catch(() => {}), 1500); }; // let the old page stay until the new one draws
  }, [bytes]);
  return [doc, error];
}

/** Draws one page. onViewport receives the mapping between screen and PDF coordinates. */
export function PageCanvas({ doc, number, scale, onViewport, className = '' }) {
  const canvas = useRef(null);
  useEffect(() => {
    let task;
    let stopped = false;
    doc.getPage(number).then((page) => {
      if (stopped) return;
      const viewport = page.getViewport({ scale });
      const off = document.createElement('canvas');
      off.width = viewport.width;
      off.height = viewport.height;
      task = page.render({ canvasContext: off.getContext('2d'), viewport });
      task.promise.then(() => {
        if (stopped || !canvas.current) return;
        canvas.current.width = off.width;
        canvas.current.height = off.height;
        canvas.current.getContext('2d').drawImage(off, 0, 0);
        onViewport?.(viewport, page);
      }, () => {});
    }).catch(() => {});
    return () => { stopped = true; task?.cancel(); };
  }, [doc, number, scale]);
  return <canvas ref={canvas} className={`bg-white ${className}`} />;
}

// Every page, exactly as the file will look.
export default function PdfPages({ bytes }) {
  const [doc, error] = usePdf(bytes);
  if (error) return <p role="alert" className="text-amber-300">{error}</p>;
  if (!doc) return <p className="text-slate-400">Opening...</p>;
  return (
    <div className="space-y-4">
      {Array.from({ length: doc.numPages }, (_, i) => <PageCanvas key={i} doc={doc} number={i + 1} scale={1.5} className="h-auto w-full rounded-lg" />)}
    </div>
  );
}
