// Paylor M-Pesa client. https://docs.paylorke.com
import { createHmac, timingSafeEqual } from 'node:crypto';

export function createPaylor({ apiKey, channelId, webhookSecret, callbackUrl, base = 'https://api.paylorke.com/api/v1', fetchFn = fetch }) {
  async function call(path, options = {}) {
    const res = await fetchFn(`${base}${path}`, {
      ...options,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', ...options.headers },
      signal: AbortSignal.timeout(30000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(`Paylor request failed (${res.status}) ${body.message || body.error || ''}`);
    return body;
  }
  return {
    stkPush: async ({ phone, amount, reference }) => {
      const body = await call('/merchants/payments/stk-push', {
        method: 'POST', headers: { 'Idempotency-Key': reference },
        body: JSON.stringify({ phone, amount, reference, description: 'GazaDev PDF clean download',
          ...(channelId && { channelId }), ...(callbackUrl && { callbackUrl }) }),
      });
      return body.transactionId;
    },
    query: (transactionId) => call(`/merchants/payments/transactions/${encodeURIComponent(transactionId)}`),
    // HMAC SHA-256 (hex) of the exact bytes received.
    verify: (rawBody, signature) => {
      if (!webhookSecret || typeof signature !== 'string') return false;
      const expected = Buffer.from(createHmac('sha256', webhookSecret).update(rawBody).digest('hex'));
      const given = Buffer.from(signature);
      return given.length === expected.length && timingSafeEqual(given, expected);
    },
  };
}

export const outcome = (status) => {
  const s = String(status || '').toUpperCase();
  if (['COMPLETED', 'SETTLED', 'CONFIRMED'].includes(s)) return 'success';
  return ['FAILED', 'CANCELLED'].includes(s) ? 'failed' : 'pending';
};

export function normalisePhone(value) {
  const digits = String(value || '').replace(/[\s()+-]/g, '');
  const phone = digits.replace(/^0(?=[17]\d{8}$)/, '254').replace(/^(?=[17]\d{8}$)/, '254');
  return /^254[17]\d{8}$/.test(phone) ? phone : null;
}
