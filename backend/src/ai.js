export function createAi({ key, base = "https://api.openai.com/v1", model = "gpt-4o-mini" } = {}) {
  const normalizedBase = String(base).replace(/\/+$/, "");
  const trimmedKey = String(key || "").trim();

  return async function generate(prompt) {
    if (!trimmedKey) {
      throw new Error("AI_API_KEY is not configured");
    }

    const res = await fetch(`${normalizedBase}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${trimmedKey}`,
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: "system",
            content:
              "You are a concise CV writing assistant. Improve clarity and ATS phrasing without inventing facts.",
          },
          { role: "user", content: prompt },
        ],
        temperature: 0.4,
      }),
    });

    if (!res.ok) {
      const text = await res.text();
      throw new Error(`AI request failed (${res.status}): ${text}`);
    }

    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || "";
  };
}
