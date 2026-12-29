import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generateKeyPair, exportJWK, SignJWT } from 'jose';
import { createVerifier } from '../src/auth.js';

test('accepts a valid Neon token and rejects others', async () => {
  const { publicKey, privateKey } = await generateKeyPair('EdDSA', { crv: 'Ed25519' });
  const jwk = { ...(await exportJWK(publicKey)), kid: 'k1', alg: 'EdDSA' };
  const server = createServer((_q, res) => res.end(JSON.stringify({ keys: [jwk] }))).listen(0);
  const origin = `http://localhost:${server.address().port}`;
  const sign = (aud, exp = '5m') => new SignJWT({ role: 'authenticated' }).setProtectedHeader({ alg: 'EdDSA', kid: 'k1' })
    .setSubject('u1').setIssuer(origin).setAudience(aud).setExpirationTime(exp).sign(privateKey);
  try {
    const verify = createVerifier(`${origin}/neondb/auth`);
    assert.deepEqual(await verify(await sign(origin)), { id: 'u1' });
    await assert.rejects(verify(await sign('http://other.example')));
    await assert.rejects(verify(await sign(origin, '-1m')));
    await assert.rejects(verify('not-a-token'));
  } finally { server.close(); }
});
