function escapePdfText(value = "") {
  return String(value)
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

export function renderPdf(cv = {}, res) {
  const lines = [
    cv.name || cv.fullName || "CVGenius AI Resume",
    cv.role ? `Target Role: ${cv.role}` : "",
    [cv.email, cv.phone].filter(Boolean).join(" | "),
    "",
    "Summary",
    cv.summary || "",
    "",
    "Skills",
    Array.isArray(cv.skills) ? cv.skills.join(", ") : String(cv.skills || ""),
    "",
    "Experience",
    ...(Array.isArray(cv.experience) ? cv.experience : [cv.experience || ""]),
    "",
    "Education",
    ...(Array.isArray(cv.education) ? cv.education : [cv.education || ""]),
  ]
    .filter((line, idx, arr) => line !== "" || (idx > 0 && arr[idx - 1] !== ""))
    .slice(0, 45);

  const streamParts = ["BT", "/F1 11 Tf", "50 760 Td", "14 TL"];
  lines.forEach((line, index) => {
    const safe = escapePdfText(line);
    streamParts.push(index === 0 ? `(${safe}) Tj` : `T* (${safe}) Tj`);
  });
  streamParts.push("ET");
  const stream = streamParts.join("\n");

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj",
    `4 0 obj << /Length ${Buffer.byteLength(stream, "utf8")} >> stream\n${stream}\nendstream endobj`,
    "5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += obj + "\n";
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  const buf = Buffer.from(pdf, "utf8");
  if (res && typeof res.end === "function") {
    res.end(buf);
    return;
  }
  return buf;
}
