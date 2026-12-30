import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { PDFDocument } from 'pdf-lib';
import { createApp } from '../src/app.js';
import { createStore } from '../src/store.js';
import { createPaylor, normalisePhone } from '../src/paylor.js';
import { checkReview } from '../src/review.js';
import { clean } from '../src/cv.js';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const sql = readFileSync(new URL('../../database/001_documents_and_payments.sql', import.meta.url), 'utf8');

async function setup() {
  const db = new PGlite();
  await db.exec('create schema neon_auth; create table neon_auth."user" (id uuid primary key);');
  await db.exec(sql);
  await db.exec(sql); // running it twice must be harmless
  await db.query('insert into neon_auth."user" values ($1), ($2)', [A, B]);
  const gateway = { pushes: [], status: 'PENDING', amount: 30 };
  const paylor = createPaylor({ apiKey: 'k', webhookSecret: 's', fetchFn: async (url, options) => {
    if (options.method === 'POST') {
      gateway.pushes.push(JSON.parse(options.body));
      return Response.json({ transactionId: `t${gateway.pushes.length}`, status: 'SENT' });
    }
    return Response.json({ status: gateway.status, amount: gateway.amount });
  } });
  const app = createApp({ store: createStore((q, p) => db.query(q, p)), paylor, verifyUser: async (t) => ({ id: t === 'b' ? B : A }) });
  const server = app.listen(0);
  const url = `http://localhost:${server.address().port}/api`;
  const call = (path, { token = 'a', body, type = 'application/json', method = body ? 'POST' : 'GET' } = {}) =>
    fetch(url + path, { method, headers: { Authorization: `Bearer ${token}`, ...(body && { 'Content-Type': type }) },
      body: body && (type === 'application/json' ? JSON.stringify(body) : body) });
  return { db, gateway, server, url, call };
}

async function samplePdf() {
  const pdf = await PDFDocument.create();
  pdf.addPage([300, 400]).drawText('Hello');
  pdf.addPage([400, 300]);
  return Buffer.from(await pdf.save());
}
const upload = async (call, bytes, query = '') => (await (await call(`/documents/pdf?name=test.pdf${query}`, { body: bytes, type: 'application/pdf' })).json()).id;

test('documents are private to their owner', async () => {
  const { call, server } = await setup();
  try {
    const id = await upload(call, await samplePdf());
    for (const path of [`/documents/${id}`, `/documents/${id}/file`, `/documents/${id}/source`]) assert.equal((await call(path, { token: 'b' })).status, 404);
    assert.equal((await call(`/documents/${id}`, { token: 'b', method: 'DELETE' })).status, 404);
    assert.equal((await (await call('/documents', { token: 'b' })).json()).documents.length, 0);
    const cv = await (await call('/documents/cv', { body: { name: 'My CV', template: 'classic', form: { name: 'A', email: 'a@b.c', skills: 'x, y', experience: [{ title: 'T', bullets: 'one\ntwo' }] } } })).json();
    assert.equal((await call(`/documents/${cv.id}/file`)).status, 200);
    assert.equal((await call(`/documents/${id}`, { method: 'PATCH', body: { name: 'New' } })).status, 200);
    assert.equal((await (await call('/documents')).json()).documents.length, 2);
    assert.equal((await call(`/documents/${id}`, { method: 'DELETE' })).status, 200);
  } finally { server.close(); }
});

test('free download is watermarked; clean needs a confirmed payment', async () => {
  const { call, server, gateway, url } = await setup();
  try {
    const bytes = await samplePdf();
    const id = await upload(call, bytes);
    const free = Buffer.from(await (await call(`/documents/${id}/file?variant=free`)).arrayBuffer());
    assert.notEqual(free.length, bytes.length);
    assert.equal((await call(`/documents/${id}/file?variant=clean`)).status, 402);

    const pay = await (await call('/payments', { body: { documentId: id, phone: '0712 345 678' } })).json();
    assert.equal(pay.status, 'pending');
    assert.equal(gateway.pushes[0].phone, '254712345678');
    await call('/payments', { body: { documentId: id, phone: '0712345678' } }); // second click
    assert.equal(gateway.pushes.length, 1);
    assert.equal((await call(`/documents/${id}/file?variant=clean`)).status, 402); // prompt sent is not paid

    const reference = gateway.pushes[0].reference;
    const hook = (payload, secret = 's') => {
      const raw = JSON.stringify(payload);
      return fetch(`${url}/webhooks/paylor`, { method: 'POST', body: raw, headers: { 'Content-Type': 'application/json', 'X-Webhook-Signature': createHmac('sha256', secret).update(raw).digest('hex') } });
    };
    const ok = { event: 'payment.success', transaction: { reference, amount: 30, status: 'COMPLETED', mpesaReceipt: 'ABC' } };
    assert.equal((await hook(ok, 'wrong')).status, 401);
    assert.equal((await hook({ ...ok, transaction: { ...ok.transaction, amount: 1 } })).status, 200);
    assert.equal((await call(`/documents/${id}/file?variant=clean`)).status, 402); // wrong amount
    assert.equal((await hook(ok)).status, 200);
    assert.equal((await hook(ok)).status, 200); // repeated delivery
    const clean_ = Buffer.from(await (await call(`/documents/${id}/file?variant=clean`)).arrayBuffer());
    assert.ok(clean_.equals(bytes));
    assert.equal((await call(`/documents/${id}/file?variant=clean`, { token: 'b' })).status, 404);
    await call('/payments', { body: { documentId: id, phone: '0712345678' } });
    assert.equal(gateway.pushes.length, 1); // never charged twice

    const changed = await PDFDocument.load(bytes); changed.addPage();
    await upload(call, Buffer.from(await changed.save()), `&id=${id}`);
    assert.equal((await call(`/documents/${id}/file?variant=clean`)).status, 402); // new version
    const again = await upload(call, bytes); // the paid file uploaded again stays paid
    assert.equal((await call(`/documents/${again}/file?variant=clean`)).status, 200);
  } finally { server.close(); }
});

test('status polling handles failure and success', async () => {
  const { call, server, gateway } = await setup();
  try {
    const id = await upload(call, await samplePdf());
    const first = await (await call('/payments', { body: { documentId: id, phone: '0112345678' } })).json();
    gateway.status = 'FAILED';
    assert.equal((await (await call(`/payments/${first.id}`)).json()).status, 'failed');
    gateway.status = 'PENDING';
    const second = await (await call('/payments', { body: { documentId: id, phone: '0112345678' } })).json();
    gateway.status = 'COMPLETED';
    assert.equal((await (await call(`/payments/${second.id}`)).json()).status, 'success');
    assert.equal((await call(`/payments/${second.id}`, { token: 'b' })).status, 404);
  } finally { server.close(); }
});

test('rejects bad uploads and phone numbers', async () => {
  const { call, server } = await setup();
  try {
    assert.equal((await call('/documents/pdf', { body: Buffer.from('hello'), type: 'application/pdf' })).status, 400);
    assert.equal(normalisePhone('+254 712-345678'), '254712345678');
    assert.equal(normalisePhone('12345'), null);
  } finally { server.close(); }
});

test('AI suggestions are limited to real fields and known numbers', () => {
  const cv = clean({ name: 'A', email: 'a@b.c', summary: 'helper', experience: [{ title: 'T', bullets: ['did work'] }] });
  const out = checkReview(cv, { suggestions: [
    { path: 'summary', after: 'Helpful assistant', reason: 'clearer' },
    { path: 'experience.0.bullets.0', after: 'Served 500 people' },
    { path: 'name', after: 'B' },
  ] });
  assert.deepEqual(out.suggestions.map((s) => s.path), ['summary']);
  assert.ok(out.missing.includes('Skills'));
});
