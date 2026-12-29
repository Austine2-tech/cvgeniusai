export function clean(cv = {}) {
  const text = (v) => (typeof v === "string" ? v.trim() : "");
  const list = (arr) =>
    Array.isArray(arr) ? arr.map((x) => text(x)).filter(Boolean) : [];

  const name = text(cv.name || cv.fullName);
  return {
    name,
    fullName: name,
    email: text(cv.email),
    phone: text(cv.phone),
    role: text(cv.role),
    summary: text(cv.summary),
    skills: list(cv.skills),
    experience: list(cv.experience),
    education: list(cv.education),
  };
}

export function buildPrompt(cv = {}, instruction = "") {
  const cleaned = clean(cv);
  return [
    instruction
      ? `Instruction: ${instruction}`
      : "Instruction: Polish CV wording.",
    `Target Role: ${cleaned.role || "General"}`,
    `Summary:\n${cleaned.summary || "(empty)"}`,
    `Skills:\n${cleaned.skills.join(", ") || "(none)"}`,
    `Experience:\n${cleaned.experience.join("\n") || "(none)"}`,
    `Education:\n${cleaned.education.join("\n") || "(none)"}`,
  ].join("\n\n");
}

export function merge(baseCv = {}, suggestion = "") {
  const cleaned = clean(baseCv);
  const trimmed = typeof suggestion === "string" ? suggestion.trim() : "";
  if (!trimmed) return cleaned;

  return {
    ...cleaned,
    summary: trimmed,
  };
}
