// Neon Auth creates the codes and calls this webhook; the email is sent from your SMTP account.
// https://neon.com/docs/auth/guides/webhooks
import { createPublicKey, verify } from 'node:crypto';
import express from 'express';
import nodemailer from 'nodemailer';

export function createMailer({ host, port = 587, user, pass, from }) {
  const transport = nodemailer.createTransport({ host, port: Number(port), secure: Number(port) === 465,
    auth: { user, pass }, connectionTimeout: 4000, greetingTimeout: 4000, socketTimeout: 8000 });
  return (message) => transport.sendMail({ from: from || user, ...message });
}

export function createNeonVerifier(baseUrl, fetchFn = fetch) {
  let keys = new Map();
  let fetchedAt = 0;
  const load = async () => {
    const res = await fetchFn(`${baseUrl}/.well-known/jwks.json`, { signal: AbortSignal.timeout(4000) });
    keys = new Map((await res.json()).keys.map((k) => [k.kid, createPublicKey({ key: k, format: 'jwk' })]));
    fetchedAt = Date.now();
  };
  load().catch(() => {}); // have the keys ready before the first code is requested
  return async (rawBody, headers) => {
    const signature = headers['neon-better-auth-signature'];
    const kid = headers['neon-better-auth-signature-kid'];
    const timestamp = headers['neon-better-auth-timestamp'];
    if (!signature || !kid || !timestamp || !(Math.abs(Date.now() - Number(timestamp)) <= 5 * 60000)) return false;
    if (!keys.has(kid) && Date.now() - fetchedAt > 10000) await load();
    const [head, empty, sig] = signature.split('.');
    if (!keys.has(kid) || empty !== '' || !sig) return false;
    const body = Buffer.from(`${timestamp}.${rawBody.toString('base64url')}`).toString('base64url');
    return verify(null, Buffer.from(`${head}.${body}`), keys.get(kid), Buffer.from(sig, 'base64url'));
  };
}

const PURPOSE = { 'email-verification': 'verify your email', 'forget-password': 'reset your password', 'sign-in': 'sign in' };

export function otpEmail(to, { otp_code: code, otp_type: type }) {
  const purpose = PURPOSE[type] || 'continue';
  return { to, subject: `${code} is your CVGenius AI code`,
    text: `Use this code to ${purpose}: ${code}\n\nIt expires in a few minutes. If you did not ask for it, ignore this email.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:420px"><h2 style="color:#1a2a63">CVGenius AI</h2><p>Use this code to ${purpose}:</p><p style="font-size:30px;font-weight:bold;letter-spacing:6px">${String(code).replace(/[^\w-]/g, '')}</p><p style="color:#666;font-size:13px">It expires in a few minutes. If you did not ask for it, ignore this email.</p></div>` };
}

export function authMailRoute({ sendMail, verifyNeon }) {
  const sent = new Set(); // Neon retries with the same event id
  return [express.raw({ type: () => true, limit: '20kb' }), async (req, res) => {
    if (!sendMail || !verifyNeon) return res.status(503).end();
    try {
      if (!Buffer.isBuffer(req.body) || !(await verifyNeon(req.body, req.headers))) return res.status(401).end();
      const event = JSON.parse(req.body.toString('utf8'));
      // Anything else must not be answered with a plain 200: it could be silently lost.
      if (event.event_type !== 'send.otp' || !event.user?.email || !event.event_data?.otp_code) return res.status(400).end();
      if (!sent.has(event.event_id)) {
        await sendMail(otpEmail(event.user.email, event.event_data));
        sent.add(event.event_id);
        if (sent.size > 500) sent.delete(sent.values().next().value);
      }
      return res.status(200).end();
    } catch (err) {
      console.error('Code email failed:', err.message);
      return res.status(500).end();
    }
  }];
}
