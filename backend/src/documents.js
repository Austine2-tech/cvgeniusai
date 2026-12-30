import { createHash, randomUUID } from 'node:crypto';
import express from 'express';
import rateLimit from 'express-rate-limit';
import { clean } from './cv.js';
import { renderPdf, TEMPLATES } from './pdf.js';
import { watermark, inspectPdf } from './watermark.js';
import { normalisePhone, outcome } from './paylor.js';

export const PRICE_KES = 30;
const MAX_FILE = 10 * 1024 * 1024;
const MAX_DOCS = 30;
const MAX_TOTAL = 80 * 1024 * 1024;
const PROMPT_SECONDS = 90; // after this an unanswered prompt may be retried
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const title = (v, fallback) => (typeof v === 'string' && v.trim() ? v.trim().replace(/[\\/:*?"<>|\r\n]/g, ' ').slice(0, 120) : fallback);
export const safe = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const sendPdf = (res, bytes, name) => {
  res.type('application/pdf').attachment(`${name.replace(/\.pdf$/i, '')}.pdf`);
  res.end(Buffer.from(bytes));
};

export function createSettle(store) {
  // The only place a payment becomes successful: from Paylor's signed webhook or its status API.
  return async (payment, info) => {
    let status = outcome(info.status);
    if (status === 'success' && !(Number(info.amount) >= payment.amount && (!info.reference || info.reference === payment.reference))) {
      console.error(`Payment ${payment.reference}: amount or reference does not match, not unlocked.`);
      return;
    }
    if (status !== 'pending') await store.setStatus(payment.id, status, info.mpesaReceipt || info.metadata?.mpesaReceipt);
  };
}

export function documentRoutes({ store, paylor, auth }) {
  const router = express.Router();
  // Free download of an edited PDF. Needs no database and never depends on payment.
  router.post('/watermark', auth, express.raw({ type: 'application/pdf', limit: MAX_FILE }), safe(async (req, res) => {
    if (!Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'That is not a PDF file.' });
    let out;
    try { out = await watermark(req.body); } catch { return res.status(400).json({ error: 'This PDF is locked or damaged.' }); }
    return sendPdf(res, out, title(req.query.name, 'document'));
  }));
  if (!store) {
    router.use(['/documents', '/payments'], (_req, res) => res.status(503).json({ error: 'Saving is not set up on the server yet (DATABASE_URL).' }));
    return router;
  }
  const settle = createSettle(store);
  const need = safe(async (req, res, next) => {
    req.doc = UUID.test(req.params.id) ? await store.get(req.user.id, req.params.id) : null;
    return req.doc ? next() : res.status(404).json({ error: 'Document not found.' });
  });
  const room = async (req, res, addedBytes, isNew) => {
    const use = await store.usage(req.user.id);
    if ((isNew && use.count >= MAX_DOCS) || use.bytes + addedBytes > MAX_TOTAL) {
      res.status(413).json({ error: 'Your storage is full. Delete some documents first.' });
      return false;
    }
    return true;
  };
  const save = async (req, res, id, doc) => {
    if (id) {
      const row = UUID.test(id) ? await store.update(req.user.id, id, doc) : null;
      return row ? res.json({ id: row.id }) : res.status(404).json({ error: 'Document not found.' });
    }
    return res.status(201).json({ id: (await store.create(req.user.id, doc)).id });
  };

  router.get('/documents', auth, safe(async (req, res) => res.json({ documents: await store.list(req.user.id), price: PRICE_KES, payments: Boolean(paylor) })));

  router.post('/documents/cv', auth, safe(async (req, res) => {
    const { id, form } = req.body || {};
    if (!form || typeof form !== 'object' || JSON.stringify(form).length > 60000) return res.status(400).json({ error: 'The CV is missing or too large.' });
    if (!(await room(req, res, 0, !id))) return undefined;
    const template = TEMPLATES[req.body.template] ? req.body.template : 'modern';
    return save(req, res, id, { kind: 'cv', name: title(req.body.name, 'My CV'), template, data: JSON.stringify(form) });
  }));

  router.post('/documents/pdf', auth, express.raw({ type: 'application/pdf', limit: MAX_FILE }), safe(async (req, res) => {
    const file = req.body;
    if (!Buffer.isBuffer(file) || file.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'That is not a PDF file.' });
    let pages;
    try { pages = await inspectPdf(file); } catch { return res.status(400).json({ error: 'This PDF is locked or damaged. Remove its password first.' }); }
    const { id } = req.query;
    if (!(await room(req, res, file.length, !id))) return undefined;
    return save(req, res, id, { kind: 'pdf', name: title(req.query.name, 'Document.pdf'), file, pages,
      fileHash: createHash('sha256').update(file).digest('hex') });
  }));

  router.get('/documents/:id', auth, need, (req, res) => {
    const { file, fileHash, ...doc } = req.doc;
    res.json(doc);
  });

  // The editable working copy, so a saved PDF can be opened again in PDF Studio.
  router.get('/documents/:id/source', auth, need, (req, res) =>
    (req.doc.file ? sendPdf(res, req.doc.file, req.doc.name) : res.status(404).json({ error: 'No file.' })));

  // variant=free (watermarked) or clean (needs a confirmed payment). CVs from the builder are free and unmarked.
  router.get('/documents/:id/file', auth, need, safe(async (req, res) => {
    const { doc } = req;
    if (doc.kind === 'cv') {
      res.type('application/pdf').attachment(`${doc.name}.pdf`);
      return renderPdf(clean(toCv(doc.data)), res, doc.template);
    }
    if (req.query.variant === 'clean') {
      if (!doc.paid) return res.status(402).json({ error: `Pay KES ${PRICE_KES} to download without the watermark.` });
      return sendPdf(res, doc.file, `${doc.name.replace(/\.pdf$/i, '')}-clean`);
    }
    await store.markFree(req.user.id, doc.id);
    return sendPdf(res, await watermark(doc.file), doc.name);
  }));

  router.patch('/documents/:id', auth, need, safe(async (req, res) => {
    const name = title(req.body?.name);
    if (!name) return res.status(400).json({ error: 'Enter a name.' });
    await store.rename(req.user.id, req.doc.id, name);
    return res.json({ ok: true });
  }));
  router.delete('/documents/:id', auth, need, safe(async (req, res) => {
    await store.remove(req.user.id, req.doc.id);
    res.json({ ok: true });
  }));

  const payLimit = rateLimit({ windowMs: 10 * 60 * 1000, limit: 5, keyGenerator: (req) => req.user.id,
    message: { error: 'Too many payment attempts. Wait a few minutes.' } });
  const view = (p) => ({ id: p.id, status: p.status, amount: p.amount, receipt: p.receipt });

  async function refresh(payment) {
    if (payment.status !== 'success' && payment.provider_id && paylor) {
      try { await settle(payment, await paylor.query(payment.provider_id)); } catch (err) { console.error(err.message); }
    }
  }

  router.post('/payments', auth, payLimit, safe(async (req, res) => {
    if (!paylor) return res.status(503).json({ error: 'Payments are not set up yet. The free download still works.' });
    const id = req.body?.documentId;
    const doc = UUID.test(id) ? await store.get(req.user.id, id) : null;
    if (!doc || doc.kind !== 'pdf') return res.status(404).json({ error: 'Save the PDF first.' });
    const phone = normalisePhone(req.body.phone);
    if (!phone) return res.status(400).json({ error: 'Enter a Safaricom number such as 0712345678.' });

    let paid = await store.paidFor(req.user.id, doc.fileHash);
    if (paid) return res.json(view(paid)); // never charge twice for the same file
    const waiting = await store.pendingFor(doc.id, doc.fileHash);
    if (waiting) {
      await refresh(waiting);
      paid = await store.paidFor(req.user.id, doc.fileHash);
      if (paid) return res.json(view(paid));
      if (waiting.age < PROMPT_SECONDS) {
        const now = await store.payment(req.user.id, waiting.id);
        if (now.status === 'pending') return res.json(view(now));
      } else await store.setStatus(waiting.id, 'expired');
    }
    const payment = await store.createPayment({ userId: req.user.id, documentId: doc.id, fileHash: doc.fileHash,
      amount: PRICE_KES, phone, reference: `CVG-${randomUUID()}` });
    if (!payment) return res.status(409).json({ error: 'A payment prompt was just sent. Check your phone.' });
    try {
      await store.setProviderId(payment.id, await paylor.stkPush({ phone, amount: PRICE_KES, reference: payment.reference }));
    } catch (err) {
      console.error(err.message);
      await store.setStatus(payment.id, 'failed');
      return res.status(502).json({ error: 'Could not start the M-Pesa payment. You were not charged by this app; try again or use the free download.' });
    }
    return res.status(201).json(view(payment));
  }));

  router.get('/payments/:id', auth, safe(async (req, res) => {
    let payment = UUID.test(req.params.id) ? await store.payment(req.user.id, req.params.id) : null;
    if (!payment) return res.status(404).json({ error: 'Payment not found.' });
    if (payment.status !== 'success') {
      await refresh(payment);
      payment = await store.payment(req.user.id, payment.id);
    }
    return res.json(view(payment));
  }));
  return router;
}

// Stored CVs keep the form's shape (text areas); the PDF renderer wants lists.
export function toCv(form = {}) {
  const split = (v, by) => (typeof v === 'string' ? v.split(by) : v);
  return { ...form, skills: split(form.skills, ','), certifications: split(form.certifications, '\n'),
    experience: (form.experience || []).map((j) => ({ ...j, bullets: split(j.bullets, '\n') })) };
}

export function webhookRoute({ store, paylor }) {
  const settle = store && createSettle(store);
  return [express.raw({ type: () => true, limit: '100kb' }), safe(async (req, res) => {
    if (!store || !paylor) return res.status(503).end();
    if (!paylor.verify(req.body, req.get('X-Webhook-Signature'))) return res.status(401).json({ error: 'Bad signature' });
    let body;
    try { body = JSON.parse(req.body.toString('utf8')); } catch { return res.status(400).end(); }
    const tx = body.transaction || {};
    const payment = tx.reference ? await store.paymentByReference(tx.reference) : null;
    if (payment) await settle(payment, { ...tx, status: body.event === 'payment.failed' ? 'FAILED' : tx.status });
    return res.json({ received: true });
  })];
}
