// AI provider client (OpenAI-compatible chat completions).
//
// Why this file is defensive: the site kept failing with a generic
// "The AI did not answer" because three settings must agree — the key, the
// model and the base URL. A Gemini key/model sent to the OpenAI base URL
// (the old default) is rejected, a base URL pasted with a trailing slash
// produced "//chat/completions", and a reply wrapped in ```json fences
// crashed JSON.parse. All three are corrected or tolerated here, and the
// real upstream status is kept on the error so server logs say why.

export const OPENAI_BASE = 'https://api.openai.com/v1';
export const GEMINI_BASE = 'https://generativelanguage.googleapis.com/v1beta/openai';
export const DEFAULT_OPENAI_MODEL = 'gpt-4o-mini';
export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

const clean = (value) => String(value ?? '').trim().replace(/^(["'])([\s\S]*)\1$/, '$2').trim();

// Accept a base pasted as ".../v1/", ".../v1beta/openai/" or even the full
// ".../chat/completions" endpoint, and always end with no trailing slash.
export function normalizeBase(value) {
  const text = clean(value).replace(/\/+$/, '').replace(/\/chat\/completions$/i, '').replace(/\/+$/, '');
  return text || undefined;
}

// Make key/model/base agree. Explicit settings win, except for the one
// combination that can never work: a Gemini model on the OpenAI endpoint
// (or an OpenAI model on the Gemini endpoint) is pointed at its own home.
export function resolveAiConfig({ key, model, base } = {}) {
  let resolvedModel = clean(model) || undefined;
  let resolvedBase = normalizeBase(base);
  const geminiModel = /^gemini[-.]/i.test(resolvedModel ?? '');
  const geminiBase = /generativelanguage\.googleapis\.com/i.test(resolvedBase ?? '');

  if (geminiModel && (!resolvedBase || resolvedBase === OPENAI_BASE)) resolvedBase = GEMINI_BASE;
  if (geminiBase && (!resolvedModel || /^(gpt-|o\d|chatgpt)/i.test(resolvedModel))) {
    resolvedModel = DEFAULT_GEMINI_MODEL;
  }
  return {
    key: clean(key),
    model: resolvedModel || DEFAULT_OPENAI_MODEL,
    base: resolvedBase || OPENAI_BASE,
  };
}

// Models sometimes wrap JSON in fences or add a sentence before it.
export function parseAiJson(content) {
  const text = Array.isArray(content)
    ? content.map((part) => (typeof part === 'string' ? part : part?.text ?? '')).join('')
    : String(content ?? '');
  const stripped = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  if (!stripped) throw new Error('AI returned an empty reply');
  try {
    return JSON.parse(stripped);
  } catch {
    const start = stripped.indexOf('{');
    const end = stripped.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(stripped.slice(start, end + 1));
    throw new Error('AI returned a reply that was not JSON');
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function createAi({ key, model, base, fetchFn = fetch, sleepFn = sleep } = {}) {
  const config = resolveAiConfig({ key, model, base });

  const attempt = async (messages, { jsonMode = true } = {}) => {
    const res = await fetchFn(`${config.base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${config.key}` },
      body: JSON.stringify({
        model: config.model,
        messages,
        ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) {
      // Keep the provider's own explanation (status + message) for the
      // server log. It never contains the API key.
      let detail = '';
      try {
        const body = await res.text();
        try { detail = JSON.parse(body)?.error?.message ?? ''; } catch { detail = body; }
      } catch { /* body unreadable; status alone still helps */ }
      const err = new Error(
        `AI request failed (${res.status}) model=${config.model} base=${config.base}` +
        (detail ? `: ${String(detail).replace(/\s+/g, ' ').slice(0, 300)}` : ''),
      );
      err.status = res.status;
      err.detail = String(detail ?? '');
      throw err;
    }
    const data = await res.json();
    return parseAiJson(data?.choices?.[0]?.message?.content);
  };

  return async (messages) => {
    let lastError;
    // One retry for transient failures (rate limit, provider 5xx, network).
    for (let tries = 0; tries < 2; tries += 1) {
      try {
        return await attempt(messages);
      } catch (err) {
        lastError = err;
        // Some OpenAI-compatible providers reject response_format; the
        // prompts already demand JSON, so retry once without it.
        if (err.status === 400 && /response_format/i.test(err.detail ?? err.message)) {
          return attempt(messages, { jsonMode: false });
        }
        const transient = err.status === 429 || err.status >= 500 || err.name === 'TypeError';
        if (!transient || tries === 1) throw err;
        await sleepFn(1500);
      }
    }
    throw lastError;
  };
}
