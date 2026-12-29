import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { clean, buildPrompt, merge } from './cv.js';
import { renderPdf } from './pdf.js';

export function createApp({ verifyUser, ai, frontendUrl, trustProxy }) {
  const app = express();
  if (trustProxy) app.set('trust proxy', 1);
  app.use(cors({ origin: frontendUrl }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, authConfigured: Boolean(verifyUser), aiConfigured: Boolean(ai) }));

  const auth = async (req, res, next) => {
    try {
      const token = req.headers.authorization?.replace(/^Bearer /, '');
      req.user = token && verifyUser ? await verifyUser(token) : null;
    } catch { req.user = null; }
    return req.user ? next() : res.status(401).json({ error: 'Please sign in again.' });
  };
  const limit = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, keyGenerator: (req) => req.user.id,
    message: { error: 'Too many AI requests. Try again in an hour.' } });

  const validate = (req, res, next) => {
    req.cv = clean(req.body);
    return req.cv.name && req.cv.email ? next() : res.status(400).json({ error: 'Name and email are required.' });
  };

  app.post('/api/generate', auth, limit, validate, async (req, res) => {
    if (!ai) return res.status(503).json({ error: 'AI is not set up on the server yet.' });
    try {
      res.json(merge(req.cv, await ai(buildPrompt(req.cv))));
    } catch (err) {
      console.error(err.message);
      res.status(502).json({ error: 'The AI did not answer. Your wording is unchanged; try again.' });
    }
  });

  app.post('/api/pdf', auth, validate, (req, res) => {
    res.type('application/pdf').attachment('cv.pdf');
    renderPdf(req.cv, res);
  });
  return app;
}
