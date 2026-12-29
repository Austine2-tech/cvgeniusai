import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { clean, merge } from '../src/cv.js';

const input = { name: 'Test Person', email: 't@example.com', summary: 'IT graduate',
  experience: [{ title: 'Intern', company: 'Acme', dates: '2025', bullets: ['fixed computers'] }], skills: ['Windows'] };

async function run(deps, fn) {
  const server = createApp(deps).listen(0);
  try { await fn(`http://localhost:${server.address().port}`); } finally { server.close(); }
}
const post = (url, body, token = 'good') => fetch(url, { method: 'POST',
  headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
const verifyUser = async (t) => (t === 'good' ? { id: 'u1' } : null);

test('rejects unknown users and missing name', () => run({ verifyUser }, async (u) => {
  assert.equal((await post(`${u}/api/pdf`, input, 'bad')).status, 401);
  assert.equal((await post(`${u}/api/pdf`, { email: 'a@b.c' })).status, 400);
}));
test('returns a PDF', () => run({ verifyUser }, async (u) => {
  const res = await post(`${u}/api/pdf`, input);
  assert.equal(res.status, 200);
  assert.ok(Buffer.from(await res.arrayBuffer()).subarray(0, 5).toString() === '%PDF-');
}));
test('keeps facts and uses safe AI wording', () => run({ verifyUser, ai: async () => (
  { summary: 'IT graduate.', experience: [{ bullets: ['Repaired computers'], company: 'Fake Ltd' }], skills: ['Java'] }) }, async (u) => {
  const { cv } = await (await post(`${u}/api/generate`, input)).json();
  assert.equal(cv.experience[0].company, 'Acme');
  assert.deepEqual(cv.experience[0].bullets, ['Repaired computers']);
  assert.deepEqual(cv.skills, ['Windows']);
}));
test('refuses invented numbers and bad shapes', () => {
  const out = merge(clean(input), { summary: 'Over 10 years.', experience: [{ bullets: ['a', 'b'] }] });
  assert.equal(out.cv.summary, 'IT graduate');
  assert.deepEqual(out.cv.experience[0].bullets, ['fixed computers']);
  assert.equal(out.keptOriginal, true);
});
test('AI failure and missing AI are reported', async () => {
  await run({ verifyUser, ai: async () => { throw new Error('x'); } }, async (u) =>
    assert.equal((await post(`${u}/api/generate`, input)).status, 502));
  await run({ verifyUser }, async (u) => assert.equal((await post(`${u}/api/generate`, input)).status, 503));
});
