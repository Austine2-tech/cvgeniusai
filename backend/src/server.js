import { createVerifier } from './auth.js';
import { createApp } from './app.js';
import { createAi } from './ai.js';

const { NEON_AUTH_BASE_URL, AI_API_KEY, AI_MODEL, AI_BASE_URL,
  FRONTEND_URL = 'http://localhost:5173', TRUST_PROXY, PORT = 4000 } = process.env;

const verifyUser = NEON_AUTH_BASE_URL ? createVerifier(NEON_AUTH_BASE_URL) : null;
const ai = AI_API_KEY ? createAi({ key: AI_API_KEY, model: AI_MODEL || undefined, base: AI_BASE_URL || undefined }) : null;

createApp({ verifyUser, ai, frontendUrl: FRONTEND_URL.replace(/\/$/, ''), trustProxy: TRUST_PROXY === '1' })
  .listen(PORT, () => console.log(`API on port ${PORT}`));
