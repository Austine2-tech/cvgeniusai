export function createAi({ key, model = 'gpt-4o-mini', base = 'https://api.openai.com/v1', fetchFn = fetch }) {
  return async (messages) => {
    const res = await fetchFn(`${base}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, messages, response_format: { type: 'json_object' } }),
      signal: AbortSignal.timeout(45000),
    });
    if (!res.ok) throw new Error(`AI request failed (${res.status})`);
    const data = await res.json();
    return JSON.parse(data.choices[0].message.content);
  };
}
