import { createVerifier } from './auth.js';
import { createApp } from './app.js';
import { createAi } from './ai.js';
import { createStore } from './store.js';
import { createPaylor } from './paylor.js';
import pg from 'pg';
import { readEnv, originOf } from './env.js';
import { createMailer, createNeonVerifier } from './mail.js';

const { NEON_AUTH_BASE_URL, AI_API_KEY, AI_MODEL, AI_BASE_URL,
  FRONTEND_URL = 'http://localhost:5173', TRUST_PROXY, PORT = 4000,
  DATABASE_URL, PAYLOR_API_KEY, PAYLOR_CHANNEL_ID, PAYLOR_WEBHOOK_SECRET, PUBLIC_API_URL,
  SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAIL_FROM } = readEnv(process.env);

const verifyUser = NEON_AUTH_BASE_URL ? createVerifier(NEON_AUTH_BASE_URL) : null;
const ai = AI_API_KEY ? createAi({ key: AI_API_KEY, model: AI_MODEL || undefined, base: AI_BASE_URL || undefined }) : null;

let store = null;
if (DATABASE_URL) {
  const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 5 });
  pool.on('error', (err) => console.error('Database:', err.message)); // Neon closes idle connections
  store = createStore((sql, params) => pool.query(sql, params));
}
const paylor = PAYLOR_API_KEY ? createPaylor({ apiKey: PAYLOR_API_KEY, channelId: PAYLOR_CHANNEL_ID, webhookSecret: PAYLOR_WEBHOOK_SECRET,
  callbackUrl: PUBLIC_API_URL ? `${PUBLIC_API_URL.replace(/\/$/, '')}/api/webhooks/paylor` : undefined }) : null;

const sendMail = SMTP_HOST && SMTP_USER && SMTP_PASS
  ? createMailer({ host: SMTP_HOST, port: SMTP_PORT || 587, user: SMTP_USER, pass: SMTP_PASS, from: MAIL_FROM }) : null;
const verifyNeon = sendMail && NEON_AUTH_BASE_URL ? createNeonVerifier(NEON_AUTH_BASE_URL) : null;

createApp({ verifyUser, ai, store, paylor, sendMail, verifyNeon, frontendUrl: originOf(FRONTEND_URL), trustProxy: TRUST_PROXY === '1' })
  .listen(PORT, () => console.log(`API on port ${PORT}`));
