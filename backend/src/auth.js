import { createRemoteJWKSet, jwtVerify } from 'jose';

// Checks the sign-in token that Neon Auth issued to the browser.
export function createVerifier(baseUrl) {
  const base = baseUrl.replace(/\/$/, '');
  const keys = createRemoteJWKSet(new URL(`${base}/.well-known/jwks.json`));
  const origin = new URL(base).origin;
  return async (token) => {
    const { payload } = await jwtVerify(token, keys, { algorithms: ['EdDSA'], issuer: origin, audience: origin });
    return payload.sub && !payload.banned && payload.role !== 'anonymous' ? { id: payload.sub } : null;
  };
}
