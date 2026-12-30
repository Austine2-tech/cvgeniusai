import React, { useRef, useState } from 'react';

export default function SignaturePad({ onDone }) {
  const canvas = useRef(null);
  const [drawing, setDrawing] = useState(false);
  const point = (e) => {
    const box = canvas.current.getBoundingClientRect();
    return [(e.clientX - box.left) * (canvas.current.width / box.width), (e.clientY - box.top) * (canvas.current.height / box.height)];
  };
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const c = canvas.current.getContext('2d');
    c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = '#10205a';
    c.beginPath(); c.moveTo(...point(e));
    setDrawing(true);
  };
  const move = (e) => { if (!drawing) return; const c = canvas.current.getContext('2d'); c.lineTo(...point(e)); c.stroke(); };
  const up = () => {
    if (!drawing) return;
    setDrawing(false);
    canvas.current.toBlob(async (blob) => onDone({ data: new Uint8Array(await blob.arrayBuffer()), mime: 'image/png' }), 'image/png');
  };
  return (
    <div className="space-y-1">
      <p className="label">Draw your signature</p>
      <canvas ref={canvas} width="460" height="170" aria-label="Signature pad" onPointerDown={down} onPointerMove={move} onPointerUp={up}
        className="w-full touch-none rounded-lg bg-white" />
      <button type="button" className="link" onClick={() => { canvas.current.getContext('2d').clearRect(0, 0, 460, 170); onDone(null); }}>Clear</button>
    </div>
  );
}
