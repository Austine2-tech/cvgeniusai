import React, { useEffect, useRef, useState } from 'react';
import { api, apiFile, saveFile } from '../api.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** The server decides whether a payment succeeded; this only asks it. */
export default function PayDialog({ documentId, name, onClose, onPaid }) {
  const [phone, setPhone] = useState('');
  const [state, setState] = useState('form'); // form, sending, waiting, paid, failed, slow
  const [message, setMessage] = useState('');
  const [payment, setPayment] = useState(null);
  const open = useRef(true);
  useEffect(() => { open.current = true; return () => { open.current = false; }; }, []);

  const download = async () => {
    try {
      saveFile(await apiFile(`/documents/${documentId}/file?variant=clean`), `${name.replace(/\.pdf$/i, '')}-clean.pdf`);
    } catch (e) { setMessage(e.message); }
  };

  async function follow(first) {
    let p = first;
    setPayment(p);
    for (let i = 0; i < 40 && p.status === 'pending'; i += 1) {
      setState('waiting');
      await wait(3000);
      if (!open.current) return;
      try { p = await api(`/payments/${p.id}`); } catch (e) { setMessage(e.message); }
    }
    if (p.status === 'success') { setState('paid'); setMessage(''); onPaid?.(); await download(); }
    else if (p.status === 'pending') setState('slow');
    else setState('failed');
  }

  const pay = async (event) => {
    event.preventDefault();
    setState('sending'); setMessage('');
    try { await follow(await api('/payments', { json: { documentId, phone } })); }
    catch (e) { setState('form'); setMessage(e.message); }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Pay with M-Pesa" className="fixed inset-0 z-40 grid place-items-center bg-black/80 p-4">
      <div className="card w-full max-w-sm space-y-3">
        <h2 className="text-lg font-bold">Clean PDF — KES 30</h2>
        {(state === 'form' || state === 'sending' || state === 'failed') && (
          <form onSubmit={pay} className="space-y-3">
            {state === 'failed' && <p role="alert" className="rounded-lg bg-rose-500/10 p-3 text-sm text-rose-300">The payment was not completed. No clean download was unlocked. You can try again.</p>}
            <label className="label">M-Pesa phone number
              <input className="input" type="tel" required placeholder="0712 345 678" value={phone} onChange={(e) => setPhone(e.target.value)} />
            </label>
            <p className="text-xs text-slate-400">Unlocks this version of the document. If you edit it again, the new version needs its own payment. The free watermarked download is always available.</p>
            <button type="submit" className="btn-primary w-full" disabled={state === 'sending'}>{state === 'sending' ? 'Sending prompt...' : 'Send M-Pesa prompt'}</button>
          </form>
        )}
        {state === 'waiting' && <p role="status" className="animate-pulse text-sm">Check your phone and enter your M-Pesa PIN. This page updates by itself.</p>}
        {state === 'slow' && <>
          <p role="status" className="text-sm">We have not had confirmation yet. If you paid, check again in a moment. Do not pay twice.</p>
          <button type="button" className="btn-primary w-full" onClick={() => follow(payment)}>Check again</button>
        </>}
        {state === 'paid' && <>
          <p role="status" className="rounded-lg bg-emerald-500/10 p-3 text-sm text-emerald-300">Payment confirmed{payment?.receipt ? ` (receipt ${payment.receipt})` : ''}. Your clean PDF is downloading.</p>
          <button type="button" className="btn-primary w-full" onClick={download}>Download again</button>
        </>}
        {message && <p role="alert" className="text-sm text-amber-300">{message}</p>}
        <button type="button" className="btn-ghost w-full" onClick={onClose}>Close</button>
      </div>
    </div>
  );
}
