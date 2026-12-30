// Values pasted into a hosting dashboard often carry quotes, spaces or line breaks.
export const tidy = (value) => {
  const text = String(value ?? '').trim().replace(/^(["'])([\s\S]*)\1$/, '$2').trim();
  return text || undefined;
};

export const readEnv = (env) => Object.fromEntries(Object.entries(env).map(([key, value]) => [key, tidy(value)]));

// Browsers send only scheme://host[:port] as the origin.
export function originOf(value) {
  const text = tidy(value);
  if (!text) return undefined;
  try { return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).origin; } catch { return text; }
}
