// Edits the text objects that are really in the PDF (PDFium), instead of painting over them.
const TEXT = 1;

export function createTextEngine(m) {
  const px = m.pdfium;
  const alloc = (n) => px.wasmExports.malloc(n);
  const free = (p) => px.wasmExports.free(p);
  const floats = (n, fill) => {
    const p = alloc(n * 4);
    fill(Array.from({ length: n }, (_, i) => p + i * 4));
    const out = Array.from({ length: n }, (_, i) => px.HEAPF32[(p >> 2) + i]);
    free(p);
    return out;
  };

  const readText = (obj, textPage) => {
    const size = m.FPDFTextObj_GetText(obj, textPage, 0, 0); // bytes, including the terminator
    if (size <= 2) return '';
    const p = alloc(size);
    m.FPDFTextObj_GetText(obj, textPage, p, size);
    const text = px.UTF16ToString(p);
    free(p);
    return text;
  };
  const fontName = (font) => {
    const size = m.FPDFFont_GetBaseFontName(font, 0, 0);
    if (!size) return '';
    const p = alloc(size);
    m.FPDFFont_GetBaseFontName(font, p, size);
    const name = px.UTF8ToString(p);
    free(p);
    return name.replace(/^[A-Z]{6}\+/, '');
  };

  const describe = (obj, textPage) => {
    const font = m.FPDFTextObj_GetFont(obj);
    const name = fontName(font);
    const matrix = floats(6, ([p]) => m.FPDFPageObj_GetMatrix(obj, p));
    const [left, bottom, right, top] = floats(4, (p) => m.FPDFPageObj_GetBounds(obj, ...p));
    const size = floats(1, ([p]) => m.FPDFTextObj_GetFontSize(obj, p))[0];
    const c = alloc(16);
    const ok = m.FPDFPageObj_GetFillColor(obj, c, c + 4, c + 8, c + 12);
    const color = ok ? [0, 1, 2].map((i) => px.HEAPU32[(c >> 2) + i]) : [0, 0, 0];
    free(c);
    const flags = m.FPDFFont_GetFlags(font);
    return { obj, font, name, matrix, size, color, left, bottom, right, top,
      text: readText(obj, textPage),
      bold: /bold|black|heavy/i.test(name) || m.FPDFFont_GetWeight(font) >= 600,
      italic: /italic|oblique/i.test(name),
      family: /courier|mono|consol/i.test(name) || flags & 1 ? 'mono' : /sans|arial|helvet|calibri|verdana/i.test(name) ? 'sans' : /times|serif|georgia|garamond|cambria/i.test(name) || flags & 2 ? 'serif' : 'sans' };
  };

  function open(bytes) {
    const data = alloc(bytes.length);
    px.HEAPU8.set(bytes, data);
    const doc = m.FPDF_LoadMemDocument(data, bytes.length, '');
    if (!doc) { free(data); throw new Error('This file could not be opened. Remove its password first if it has one.'); }
    return { doc, close: () => { m.FPDF_CloseDocument(doc); free(data); } };
  }

  function withPage(bytes, index, work) {
    const file = open(bytes);
    const page = m.FPDF_LoadPage(file.doc, index);
    const textPage = m.FPDFText_LoadPage(page);
    try {
      const count = m.FPDFPage_CountObjects(page);
      const items = [];
      for (let i = 0; i < count; i += 1) {
        const obj = m.FPDFPage_GetObject(page, i);
        if (m.FPDFPageObj_GetType(obj) === TEXT) items.push({ ...describe(obj, textPage), index: i });
      }
      return work({ doc: file.doc, page, textPage, items });
    } finally {
      m.FPDFText_ClosePage(textPage);
      m.FPDF_ClosePage(page);
      file.close();
    }
  }

  const same = (a, b) => a.name === b.name && Math.abs(a.size - b.size) < 0.1 && a.color.join() === b.color.join()
    && a.matrix.slice(0, 4).every((v, i) => Math.abs(v - b.matrix[i]) < 0.001);
  const height = (i) => Math.abs(i.size * (i.matrix[3] || i.matrix[1] || 1));

  // Neighbouring pieces with the same style on one baseline are edited as one run.
  function group(items) {
    const runs = [];
    const sorted = items.filter((i) => i.text).sort((a, b) => b.matrix[5] - a.matrix[5] || a.matrix[4] - b.matrix[4]);
    for (const item of sorted) {
      const last = runs[runs.length - 1];
      const gap = last ? item.left - last.right : 0;
      if (last && same(last, item) && Math.abs(last.matrix[1]) < 0.001 && Math.abs(last.matrix[5] - item.matrix[5]) < 0.5
        && gap < height(item) * 0.7 && gap > -height(item) * 0.5) {
        if (gap > height(item) * 0.18 && !/\s$/.test(last.text) && !/^\s/.test(item.text)) last.text += ' ';
        last.text += item.text;
        last.right = Math.max(last.right, item.right);
        last.top = Math.max(last.top, item.top);
        last.bottom = Math.min(last.bottom, item.bottom);
        last.parts.push(item.index);
      } else runs.push({ ...item, parts: [item.index] });
    }
    return runs.map(({ obj, font, ...run }, id) => ({ ...run, id, height: height(run) }));
  }

  // Lines that sit directly under each other with the same style.
  function paragraphOf(runs, id) {
    const start = runs[id];
    const column = runs.filter((r) => same(r, start) && Math.abs(r.matrix[4] - start.matrix[4]) < start.height * 1.5)
      .sort((a, b) => b.matrix[5] - a.matrix[5]);
    const at = column.indexOf(start);
    const near = (a, b) => { const d = a.matrix[5] - b.matrix[5]; return d > 0 && d < start.height * 1.8; };
    let from = at;
    let to = at;
    while (from > 0 && near(column[from - 1], column[from])) from -= 1;
    while (to < column.length - 1 && near(column[to], column[to + 1])) to += 1;
    return column.slice(from, to + 1);
  }

  const runs = (bytes, index) => withPage(bytes, index, ({ items }) => group(items));
  const paragraph = (bytes, index, id) => {
    const all = runs(bytes, index);
    const lines = paragraphOf(all, id);
    return { ids: lines.map((l) => l.id), text: lines.map((l) => l.text.trim()).join(' ') };
  };

  const standard = (family, bold, italic) => {
    if (family === 'serif') return bold && italic ? 'Times-BoldItalic' : bold ? 'Times-Bold' : italic ? 'Times-Italic' : 'Times-Roman';
    const base = family === 'mono' ? 'Courier' : 'Helvetica';
    return base + (bold && italic ? '-BoldOblique' : bold ? '-Bold' : italic ? '-Oblique' : '');
  };

  const save = (doc) => {
    const writer = m.PDFiumExt_OpenFileWriter();
    m.PDFiumExt_SaveAsCopy(doc, writer);
    const size = m.PDFiumExt_GetFileWriterSize(writer);
    const p = alloc(size);
    m.PDFiumExt_GetFileWriterData(writer, p, size);
    const out = px.HEAPU8.slice(p, p + size);
    free(p);
    m.PDFiumExt_CloseFileWriter(writer);
    return out;
  };

  /**
   * change: { id, text, paragraph?, size?, color?: [r,g,b], bold?, italic?, family?, align?: 'left'|'center'|'right' }
   * Returns { bytes, substituted, underline: [{x, y, width, size, color}] }.
   */
  function edit(bytes, index, change, forceStandard = false) {
    const result = withPage(bytes, index, ({ doc, page, items }) => {
      const all = group(items);
      const run = all[change.id];
      if (!run) throw new Error('That text is no longer there. Select it again.');
      const lines = change.paragraph ? paragraphOf(all, change.id) : [run];
      const byIndex = new Map(items.map((i) => [i.index, i]));
      const original = byIndex.get(lines[0].parts[0]);
      const restyled = (change.bold !== undefined && change.bold !== run.bold) || (change.italic !== undefined && change.italic !== run.italic)
        || (change.family && change.family !== run.family);
      // A subset font only holds the letters already used, so anything new needs a substitute.
      const known = new Set(items.filter((i) => i.name === run.name).flatMap((i) => [...i.text]));
      const substituted = forceStandard || restyled || [...change.text].some((ch) => ch !== ' ' && ch !== '\n' && !known.has(ch));
      const font = substituted
        ? m.FPDFText_LoadStandardFont(doc, standard(change.family || run.family, change.bold ?? run.bold, change.italic ?? run.italic))
        : original.font;
      const scale = change.size ? change.size / run.height : 1;
      const color = change.color || run.color;
      const make = (text, x, y) => {
        const obj = m.FPDFPageObj_CreateTextObj(doc, font, original.size);
        const p = alloc((text.length + 1) * 2);
        px.stringToUTF16(text, p, (text.length + 1) * 2);
        m.FPDFText_SetText(obj, p);
        free(p);
        const matrix = alloc(24);
        px.HEAPF32.set([...original.matrix.slice(0, 4).map((v) => v * scale), x, y], matrix >> 2);
        m.FPDFPageObj_SetMatrix(obj, matrix);
        free(matrix);
        m.FPDFPageObj_SetFillColor(obj, ...color, 255);
        const [left, , right] = floats(4, (q) => m.FPDFPageObj_GetBounds(obj, ...q));
        return { obj, width: Math.max(0, right - x), left };
      };

      // Work out the new lines before touching the page.
      const x = lines[0].matrix[4];
      const y = lines[0].matrix[5];
      let texts = [change.text];
      if (change.paragraph) {
        const max = Math.max(...lines.map((l) => l.right - x)) * 1.01;
        const measure = (t) => { const made = make(t, x, y); m.FPDFPageObj_Destroy(made.obj); return made.width; };
        texts = [];
        for (const block of change.text.split('\n')) {
          let line = '';
          for (const word of block.split(/\s+/).filter(Boolean)) {
            const next = line ? `${line} ${word}` : word;
            if (line && measure(next) > max) { texts.push(line); line = word; } else line = next;
          }
          texts.push(line);
        }
      }
      const leading = lines.length > 1 ? (lines[0].matrix[5] - lines[lines.length - 1].matrix[5]) / (lines.length - 1) : run.height * 1.2;

      const removed = lines.flatMap((l) => l.parts).sort((a, b) => b - a);
      const insertAt = removed[removed.length - 1];
      for (const i of removed) {
        const obj = byIndex.get(i).obj;
        m.FPDFPage_RemoveObject(page, obj);
        m.FPDFPageObj_Destroy(obj);
      }

      const underline = [];
      let added = 0;
      let delta = 0;
      texts.forEach((text, n) => {
        if (!text.trim()) { if (!change.paragraph) delta = x - run.right; return; }
        const lineY = y - n * leading * scale;
        let made = make(text, x, lineY);
        const oldRight = lines[Math.min(n, lines.length - 1)].right;
        const shift = change.align === 'right' ? oldRight - x - made.width : change.align === 'center' ? (oldRight - x - made.width) / 2 : 0;
        if (shift) { m.FPDFPageObj_Destroy(made.obj); made = make(text, x + shift, lineY); }
        if (!change.paragraph && !shift) delta = x + made.width - run.right;
        m.FPDFPage_InsertObjectAtIndex(page, made.obj, insertAt + added);
        added += 1;
        underline.push({ x: x + shift, y: lineY - run.height * 0.12, width: made.width, size: run.height, color });
      });

      // Move the pieces that followed on the same line so they neither overlap nor leave a hole.
      if (!change.paragraph && Math.abs(delta) > 0.5 && (!change.align || change.align === 'left')) {
        let edge = run.right;
        for (const next of all.filter((r) => r.id !== run.id && Math.abs(r.matrix[5] - y) < 0.5 && r.left >= run.right - 1).sort((a, b) => a.left - b.left)) {
          if (next.left - edge > run.height) break; // a new column, leave it where it is
          for (const i of next.parts) m.FPDFPageObj_Transform(byIndex.get(i).obj, 1, 0, 0, 1, delta, 0);
          edge = next.right;
        }
      }
      m.FPDFPage_GenerateContent(page);
      return { bytes: save(doc), substituted, underline, expected: texts.join('') };
    });

    // Read it back: if the original font could not spell the new text, redo it with a standard font.
    if (!result.substituted) {
      const now = runs(result.bytes, index).map((r) => r.text).join('').replace(/\s/g, '');
      if (!now.includes(result.expected.replace(/\s/g, ''))) return edit(bytes, index, change, true);
    }
    return result;
  }

  return { runs, paragraph, edit };
}

let loading;
export function textEngine() {
  loading ??= (async () => {
    const [{ init }, { default: url }] = await Promise.all([import('@embedpdf/pdfium'), import('@embedpdf/pdfium/pdfium.wasm?url')]);
    const module = await init({ wasmBinary: await (await fetch(url)).arrayBuffer() });
    module.PDFiumExt_Init();
    return createTextEngine(module);
  })();
  return loading;
}
