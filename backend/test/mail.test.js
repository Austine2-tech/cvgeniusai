import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign } from 'node:crypto';
import { createApp } from '../src/app.js';
import { createNeonVerifier } from '../src/mail.js';

const { publicKey, privateKey } = generateKeyPairSync('ed25519');
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'k1' };

function headers(body, timestamp = String(Date.now())) {
  const head = Buffer.from('{"alg":"EdDSA","kid":"k1"}').toString('base64url');
  const inner = Buffer.from(`${timestamp}.${Buffer.from(body).toString('base64url')}`).toString('base64url');
  const sig = sign(null, Buffer.from(`${head}.${inner}`), privateKey).toString('base64url');
  return { 'Content-Type': 'application/json', 'Neon-Better-Auth-Signature': `${head}..${sig}`,
    'Neon-Better-Auth-Signature-Kid': 'k1', 'Neon-Better-Auth-Timestamp': timestamp };
}

test('sends a code only for a genuine, fresh Neon request', async () => {
  const mails = [];
  let fail = false;
  const app = createApp({ verifyNeon: createNeonVerifier('https://auth.test', async () => Response.json({ keys: [jwk] })),
    sendMail: async (m) => { if (fail) throw new Error('smtp down'); mails.push(m); } });
  const server = app.listen(0);
  const post = (body, h = headers(body)) => fetch(`http://localhost:${server.address().port}/api/webhooks/neon-auth`, { method: 'POST', body, headers: h });
  const event = (id) => JSON.stringify({ event_id: id, event_type: 'send.otp', user: { email: 'a@b.co' }, event_data: { otp_code: '123456', otp_type: 'forget-password' } });
  try {
    assert.equal((await post(event('1'))).status, 200);
    assert.equal((await post(event('1'))).status, 200); // retry of the same event
    assert.equal(mails.length, 1);
    assert.equal(mails[0].to, 'a@b.co');
    assert.match(mails[0].text, /reset your password: 123456/);
    assert.equal((await post(event('2'), headers(event('other')))).status, 401);
    assert.equal((await post(event('2'), headers(event('2'), String(Date.now() - 3600000)))).status, 401);
    fail = true;
    assert.equal((await post(event('3'))).status, 500); // so that Neon tries again
  } finally { server.close(); }
});
