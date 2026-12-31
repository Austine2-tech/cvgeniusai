import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';

test('health reports settings and the watermark route needs a signed-in user', async () => {
  const server = createApp({ verifyUser: async (t) => (t === 'good' ? { id: 'u1' } : null) }).listen(0);
  const url = `http://localhost:${server.address().port}/api`;
  const post = (token) => fetch(`${url}/watermark`, { method: 'POST', body: 'not a pdf',
    headers: { 'Content-Type': 'application/pdf', Authorization: `Bearer ${token}` } });
  try {
    assert.equal((await (await fetch(`${url}/health`)).json()).ok, true);
    assert.equal((await post('bad')).status, 401);
    assert.equal((await post('good')).status, 400);
  } finally { server.close(); }
});
