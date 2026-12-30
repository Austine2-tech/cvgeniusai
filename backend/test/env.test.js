import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readEnv, originOf } from '../src/env.js';
import { createApp } from '../src/app.js';

test('tidies pasted settings', () => {
  assert.deepEqual(readEnv({ A: '"x y"', B: ' secret\n', C: '"key\n"', D: '' }), { A: 'x y', B: 'secret', C: 'key', D: undefined });
  for (const v of ['https://a.example.com', '"https://a.example.com/"', 'a.example.com', 'https://a.example.com/#studio']) assert.equal(originOf(v), 'https://a.example.com');
});

test('the website is allowed to call the API', async () => {
  const server = createApp({ frontendUrl: originOf('"https://web.example.com/" ') }).listen(0);
  const url = `http://localhost:${server.address().port}`;
  try {
    const preflight = await fetch(`${url}/api/pdf`, { method: 'OPTIONS', headers: { Origin: 'https://web.example.com', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'authorization,content-type' } });
    assert.equal(preflight.headers.get('access-control-allow-origin'), 'https://web.example.com');
    assert.match(preflight.headers.get('access-control-allow-headers'), /authorization/);
    assert.equal((await (await fetch(`${url}/api/health`)).json()).allowedWebsite, 'https://web.example.com');
  } finally { server.close(); }
});
