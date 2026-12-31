import express from 'express';
import cors from 'cors';
import { documentRoutes, webhookRoute } from './documents.js';
import { authMailRoute } from './mail.js';

export function createApp({ verifyUser, frontendUrl, trustProxy, store, paylor, sendMail, verifyNeon }) {
  const app = express();
  if (trustProxy) app.set('trust proxy', 1);
  app.use(cors({ origin: frontendUrl }));
  // Before the JSON parser: the signature is checked against the exact bytes received.
  app.post('/api/webhooks/paylor', ...webhookRoute({ store, paylor }));
  app.post('/api/webhooks/neon-auth', ...authMailRoute({ sendMail, verifyNeon }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, authConfigured: Boolean(verifyUser), dbConfigured: Boolean(store), paymentsConfigured: Boolean(paylor), mailConfigured: Boolean(sendMail), allowedWebsite: frontendUrl }));

  const auth = async (req, res, next) => {
    try {
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      req.user = token && verifyUser ? await verifyUser(token) : null;
    } catch { req.user = null; }
    return req.user ? next() : res.status(401).json({ error: 'Please sign in again.' });
  };
  app.use('/api', documentRoutes({ store, paylor, auth }));
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too large (10 MB maximum).' });
    console.error(err.message);
    return res.status(500).json({ error: 'Something went wrong on the server.' });
  });
  return app;
}
