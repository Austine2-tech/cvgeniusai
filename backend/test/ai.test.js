import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createAi, resolveAiConfig, parseAiJson, GEMINI_BASE, OPENAI_BASE } from '../src/ai.js';

const ok = (content) => ({
  ok: true,
  status: 200,
  json: async () => ({ choices: [{ message: { content } }] }),
  text: async () => '',
});
const fail = (status, message) => ({
  ok: false,
  status,
  json: async () => ({}),
  text: async () => JSON.stringify({ error: { message } }),
});
const noSleep = async () => {};

test('a Gemini model is never sent to the OpenAI endpoint', () => {
  assert.deepEqual(
    resolveAiConfig({ key: 'k', model: 'gemini-3.5-flash-lite' }),
    { key: 'k', model: 'gemini-3.5-flash-lite', base: GEMINI_BASE },
  );
  assert.equal(resolveAiConfig({ key: 'k', model: 'gemini-3.5-flash-lite', base: OPENAI_BASE }).base, GEMINI_BASE);
  assert.equal(resolveAiConfig({ key: 'k', model: 'gpt-4o-mini', base: `${GEMINI_BASE}/` }).model, 'gemini-3.5-flash-lite');
  assert.deepEqual(
    resolveAiConfig({ key: 'k' }),
    { key: 'k', model: 'gpt-4o-mini', base: OPENAI_BASE },
  );
});

test('a pasted base URL cannot produce a double slash or double endpoint', async () => {
  const urls = [];
  const ai = createAi({
    key: 'test-key',
    model: 'gemini-3.5-flash-lite',
    base: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    fetchFn: async (url) => { urls.push(url); return ok('{"suggestions":[]}'); },
    sleepFn: noSleep,
  });
  assert.deepEqual(await ai([{ role: 'user', content: 'hi' }]), { suggestions: [] });
  assert.deepEqual(urls, ['https://generativelanguage.googleapis.com/v1beta/openai/chat/completions']);
});

test('fenced or padded JSON replies still parse', () => {
  assert.deepEqual(parseAiJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.deepEqual(parseAiJson('Here is the review: {"a":2}'), { a: 2 });
  assert.throws(() => parseAiJson(''), /empty/);
});

test('upstream failures keep their status and provider message, never the key', async () => {
  const ai = createAi({
    key: 'secret-test-key',
    model: 'gemini-3.5-flash-lite',
    fetchFn: async () => fail(401, 'API key not valid'),
    sleepFn: noSleep,
  });
  await assert.rejects(ai([]), (err) => {
    assert.equal(err.status, 401);
    assert.match(err.message, /401.*API key not valid/);
    assert.doesNotMatch(err.message, /secret-test-key/);
    return true;
  });
});

test('a provider that rejects response_format is retried without it', async () => {
  const bodies = [];
  const ai = createAi({
    key: 'k',
    model: 'gemini-3.5-flash-lite',
    fetchFn: async (_url, options) => {
      bodies.push(JSON.parse(options.body));
      return bodies.length === 1 ? fail(400, 'response_format is not supported') : ok('{"ok":true}');
    },
    sleepFn: noSleep,
  });
  assert.deepEqual(await ai([]), { ok: true });
  assert.equal(bodies[0].response_format.type, 'json_object');
  assert.equal(bodies[1].response_format, undefined);
});

test('rate limits are retried once', async () => {
  let calls = 0;
  const ai = createAi({
    key: 'k',
    fetchFn: async () => { calls += 1; return calls === 1 ? fail(429, 'quota') : ok('{"ok":true}'); },
    sleepFn: noSleep,
  });
  assert.deepEqual(await ai([]), { ok: true });
  assert.equal(calls, 2);
});
