import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { clean, buildPrompt, merge } from './cv.js';
import { renderPdf } from './pdf.js';
import { documentRoutes, webhookRoute } from './documents.js';
import { buildReviewPrompt, checkReview } from './review.js';
import { authMailRoute } from './mail.js';

export function createApp({ verifyUser, ai, frontendUrl, trustProxy, store, paylor, sendMail, verifyNeon }) {
  const app = express();
  if (trustProxy) app.set('trust proxy', 1);
  app.use(cors({ origin: frontendUrl }));
  // Before the JSON parser: the signature is checked against the exact bytes received.
  app.post('/api/webhooks/paylor', ...webhookRoute({ store, paylor }));
  app.post('/api/webhooks/neon-auth', ...authMailRoute({ sendMail, verifyNeon }));
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, authConfigured: Boolean(verifyUser), aiConfigured: Boolean(ai), dbConfigured: Boolean(store), paymentsConfigured: Boolean(paylor), mailConfigured: Boolean(sendMail), allowedWebsite: frontendUrl }));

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
    renderPdf(req.cv, res, req.body.template);
  });

  app.post('/api/review', auth, limit, validate, async (req, res) => {
    if (!ai) return res.status(503).json({ error: 'AI is not set up on the server yet.' });
    const instruction = typeof req.body.instruction === 'string' ? req.body.instruction.slice(0, 500) : '';
    const focus = typeof req.body.focus === 'string' ? req.body.focus.slice(0, 40) : '';
    try {
      res.json(checkReview(req.cv, await ai(buildReviewPrompt(req.cv, instruction, focus)), instruction, focus));
    } catch (err) {
      console.error(err.message);
      res.status(502).json({ error: 'The AI did not answer. Your CV is unchanged; try again.' });
    }
  });

  app.use('/api', documentRoutes({ store, paylor, auth }));
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too large (10 MB maximum).' });
    console.error(err.message);
    return res.status(500).json({ error: 'Something went wrong on the server.' });
  });
  return app;
}
