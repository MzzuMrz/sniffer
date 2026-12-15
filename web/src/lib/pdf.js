/* A small PDF writer, enough for Sniffer's case report: A4 pages, Helvetica body text and Courier identifiers with measured wrapping, filled rectangles (the pixel mark), lines and dashed paths (the holder map),
   document metadata in the Info dictionary and in XMP. No dependencies: the browser builds the file and
   downloads it. */

const PAGE_W = 595.28;
const PAGE_H = 841.89;

/* Courier is the PDF standard monospace font: every glyph is 600/1000 of the size wide. */

// Standard-font advance widths, in thousandths of an em (WinAnsi 32..255).
const SANS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584, 0, 556, 1000, 222, 556, 333, 1000, 556, 556, 333, 1000, 667, 333, 1000, 1000, 611, 1000, 1000, 222, 222, 333, 333, 350, 556, 1000, 333, 1000, 500, 333, 944, 1000, 500, 667, 278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611, 667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278, 556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500];
const SANS_BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584, 0, 556, 1000, 278, 556, 500, 1000, 556, 556, 333, 1000, 667, 333, 1000, 1000, 611, 1000, 1000, 278, 278, 500, 500, 350, 556, 1000, 333, 1000, 556, 333, 944, 1000, 500, 667, 278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333, 400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611, 722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278, 722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611, 556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278, 611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556];

export function textWidth(value, size = 10.5, font = "sans", bold = false) {
  const encoded = pdfText(value).replace(/\\([()\\])/g, "$1");
  return [...encoded].reduce((n, ch) => n + (font === "mono" ? 600 : (bold ? SANS_BOLD : SANS)[ch.charCodeAt(0) - 32] ?? 600), 0) * size / 1000;
}

export function wrapPoints(value, width, { size = 10.5, font = "sans", bold = false } = {}) {
  const result = [];
  const fits = text => textWidth(text, size, font, bold) <= width;
  for (const para of String(value).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      if (fits(line ? `${line} ${word}` : word)) { line = line ? `${line} ${word}` : word; continue; }
      if (line) result.push(line);
      line = "";
      for (const ch of word) {
        if (line && !fits(line + ch)) { result.push(line); line = ""; }
        line += ch;
      }
    }
    result.push(line);
  }
  return result;
}


/* Characters outside Latin-1 that the WinAnsi encoding has, and plain stand-ins for the rest. */
const WIN_ANSI = { "€": 0x80, "‚": 0x82, "„": 0x84, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97, "™": 0x99 };
const STAND_IN = { "→": "->", "←": "<-", "↔": "<->", "≈": "~", "≥": ">=", "≤": "<=", "✓": "v", "✗": "x", "×": "x", "⁄": "/", " ": " " };

/** Text as WinAnsi bytes (one char per byte), escaped for a PDF string. */
export function pdfText(text) {
  let out = "";
  for (const ch of String(text)) {
    if (STAND_IN[ch] !== undefined) { out += STAND_IN[ch]; continue; }
    const code = ch.codePointAt(0);
    if (WIN_ANSI[ch] !== undefined) out += String.fromCharCode(WIN_ANSI[ch]);
    else if (code === 0x09) out += " ";
    else if ((code >= 0x20 && code <= 0x7e) || (code >= 0xa0 && code <= 0xff)) out += ch;
    else out += `[U+${code.toString(16).toUpperCase().padStart(4, "0")}]`;
  }
  return out.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

/** Splits text into lines of at most `width` characters, at spaces when it can. */
export function wrap(text, width) {
  const lines = [];
  for (const para of String(text).split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (w.length > width) {
        if (line) { lines.push(line); line = ""; }
        lines.push(w.slice(0, width));
        w = w.slice(width);
      }
      if (!line) line = w;
      else if (line.length + 1 + w.length <= width) line += ` ${w}`;
      else { lines.push(line); line = w; }
    }
    lines.push(line);
  }
  return lines;
}

const num = n => (Math.round(n * 100) / 100).toString();
const rgb = c => c.map(v => num(v)).join(" ");

export class PdfDoc {
  /**
   * @param {{ title: string, author: string, subject: string, keywords: string[], creator: string, producer: string,
   *           margin?: number, top?: number, bottom?: number }} meta
   */
  constructor(meta) {
    this.meta = meta;
    this.margin = meta.margin ?? 48;
    this.top = meta.top ?? 92;
    this.bottom = meta.bottom ?? 60;
    this.pages = [];
    this.anchors = new Map();
    this.outline = [];
    this.attachments = [];
    this.addPage();
  }

  get width() { return PAGE_W - 2 * this.margin; }

  addPage() {
    this.page = { ops: [], links: [], section: this.page?.section };
    this.pages.push(this.page);
    this.y = PAGE_H - this.top;
  }

  /** Room for `h` points, or a new page. */
  need(h) {
    if (this.y - h < this.bottom) this.addPage();
  }

  rect(x, y, w, h, color = [0, 0, 0], page = this.page) {
    page.ops.push(`${rgb(color)} rg ${num(x)} ${num(y)} ${num(w)} ${num(h)} re f`);
  }

  line(x1, y1, x2, y2, color = [0.8, 0.8, 0.8], width = 0.6, page = this.page) {
    page.ops.push(`${rgb(color)} RG ${num(width)} w ${num(x1)} ${num(y1)} m ${num(x2)} ${num(y2)} l S`);
  }

  /** A stroked path through `points` ([x, y] pairs): solid, or dashed with `dash` ([on, off]); `round` caps
      turn a short dash into a dot. Its own graphics state, so a dash never leaks into the next stroke. */
  polyline(points, { color = [0, 0, 0], width = 0.6, dash = null, round = false } = {}, page = this.page) {
    const pts = points.map(([x, y], i) => `${num(x)} ${num(y)} ${i ? "l" : "m"}`).join(" ");
    page.ops.push(`q ${rgb(color)} RG ${num(width)} w ${round ? 1 : 0} J ${dash ? `[${dash.map(num).join(" ")}] 0 d ` : ""}${pts} S Q`);
  }

  /** A rectangle's outline, solid or dashed. */
  strokeRect(x, y, w, h, style = {}, page = this.page) {
    this.polyline([[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]], style, page);
  }

  /** A filled polygon (an arrowhead). */
  polygon(points, color = [0, 0, 0], page = this.page) {
    page.ops.push(`${rgb(color)} rg ${points.map(([x, y], i) => `${num(x)} ${num(y)} ${i ? "l" : "m"}`).join(" ")} h f`);
  }

  anchor(id, title) {
    if (this.anchors.has(id)) throw new Error(`Duplicate PDF destination ${id}`);
    this.anchors.set(id, { page: this.pages.indexOf(this.page), y: this.y });
    if (title) this.outline.push({ id, title });
  }

  link(x, y, width, height, target, page = this.page) {
    page.links.push({ x, y, width, height, target });
  }

  attach(name, content, description, mime = "text#2Fcsv") {
    this.attachments.push({ name, content, description, mime });
  }

  /** A measured line, with optional URL and automatic evidence-reference links. */
  textAt(x, y, text, { size = 9, bold = false, color = [0, 0, 0], font = this.meta.font ?? "mono", url, linkEvidence = true } = {}, page = this.page) {
    const face = font === "mono" ? (bold ? "F2" : "F1") : (bold ? "F4" : "F3");
    page.ops.push(`BT /${face} ${num(size)} Tf ${rgb(color)} rg ${num(x)} ${num(y)} Td (${pdfText(text)}) Tj ET`);
    if (url) this.link(x, y - 2, textWidth(text, size, font, bold), size + 4, { url }, page);
    if (this.meta.evidenceLinks && linkEvidence) for (const match of String(text).matchAll(/\b([ES]-\d+|EG-[0-9A-Z]+)\b/g)) {
      if (this.meta.evidenceLinks instanceof Set && !this.meta.evidenceLinks.has(match[1])) continue;
      const left = textWidth(String(text).slice(0, match.index), size, font, bold);
      this.link(x + left, y - 2, textWidth(match[0], size, font, bold), size + 4, { id: match[1] }, page);
    }
  }

  text(text, { size = 10.5, bold = false, color = [0, 0, 0], indent = 0, gap = 5, leading = 1.4, font = this.meta.font ?? "mono", url, linkEvidence } = {}) {
    for (const line of wrapPoints(text, this.width - indent, { size, font, bold })) {
      this.need(size * leading);
      this.y -= size * leading;
      this.textAt(this.margin + indent, this.y, line, { size, bold, color, font, url, linkEvidence });
    }
    this.y -= gap;
  }

  space(h) {
    this.y -= h;
  }

  /** A path made of unit squares ("Mx yhWv1h-Wz"…, the brand's pixel mark), drawn at `unit` points per cell. */
  pixels(path, x, y, unit, color, page = this.page) {
    for (const m of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\d+z/g)) {
      const cx = Number(m[1]), cy = Number(m[2]), w = Number(m[3]);
      this.rect(x + cx * unit, y - (cy + 1) * unit, w * unit, unit, color, page);
    }
  }

  /** The finished file. `decorate(page, index, count)` draws what every page repeats (header, footer). */
  build(decorate) {
    this.pages.forEach((page, i) => decorate?.(page, i, this.pages.length));
    const objects = [];
    const add = body => { objects.push(body); return objects.length; };

    const catalog = add(null);
    const pagesId = add(null);
    const fontRegular = add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>");
    const fontBold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>");
    const sans = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const sansBold = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const pageIds = this.pages.map(() => add(null));
    this.pages.forEach((page, i) => {
      const content = page.ops.join("\n");
      const stream = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      const annotations = page.links.flatMap(l => {
        const anchor = l.target.id ? this.anchors.get(l.target.id) : null;
        if (!l.target.url && !anchor) throw new Error(`Missing PDF destination ${l.target.id}`);
        const action = l.target.url ? `/A << /S /URI /URI (${pdfText(l.target.url)}) >>`
          : `/Dest [${pageIds[anchor.page]} 0 R /XYZ null ${num(anchor.y + 12)} null]`;
        return [add(`<< /Type /Annot /Subtype /Link /Rect [${num(l.x)} ${num(l.y)} ${num(l.x + l.width)} ${num(l.y + l.height)}] /Border [0 0 0] ${action} >>`)];
      });
      objects[pageIds[i] - 1] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${num(PAGE_W)} ${num(PAGE_H)}] /Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R /F3 ${sans} 0 R /F4 ${sansBold} 0 R >> >> /Contents ${stream} 0 R /Annots [${annotations.map(id => `${id} 0 R`).join(" ")}] >>`;
    });
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${pageIds.map(id => `${id} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;
    let navigation = "";
    if (this.outline.length) {
      const root = add(null);
      const entries = this.outline.map(() => add(null));
      this.outline.forEach((entry, i) => {
        const anchor = this.anchors.get(entry.id);
        objects[entries[i] - 1] = `<< /Title (${pdfText(entry.title)}) /Parent ${root} 0 R ${i ? `/Prev ${entries[i - 1]} 0 R` : ""} ${i < entries.length - 1 ? `/Next ${entries[i + 1]} 0 R` : ""} /Dest [${pageIds[anchor.page]} 0 R /XYZ null ${num(anchor.y + 12)} null] >>`;
      });
      objects[root - 1] = `<< /Type /Outlines /First ${entries[0]} 0 R /Last ${entries.at(-1)} 0 R /Count ${entries.length} >>`;
      navigation += ` /Outlines ${root} 0 R /PageMode /UseOutlines`;
    }
    if (this.attachments.length) {
      const names = this.attachments.map(a => {
        const bytes = new TextEncoder().encode(a.content);
        let data = "";
        for (const byte of bytes) data += String.fromCharCode(byte);
        const stream = add(`<< /Type /EmbeddedFile /Subtype /${a.mime} /Length ${data.length} /Params << /Size ${data.length} >> >>\nstream\n${data}\nendstream`);
        const spec = add(`<< /Type /Filespec /F (${pdfText(a.name)}) /Desc (${pdfText(a.description)}) /EF << /F ${stream} 0 R >> >>`);
        return `(${pdfText(a.name)}) ${spec} 0 R`;
      });
      navigation += ` /Names << /EmbeddedFiles << /Names [${names.join(" ")}] >> >>`;
    }

    const m = this.meta;
    const now = new Date();
    const pdfDate = `D:${now.toISOString().replace(/[-:T]/g, "").slice(0, 14)}Z`;
    const xmp = xmpPacket(m, now.toISOString());
    const metadata = add(`<< /Type /Metadata /Subtype /XML /Length ${xmp.length} >>\nstream\n${xmp}\nendstream`);
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R /Metadata ${metadata} 0 R ${navigation} >>`;
    const info = add(`<< /Title (${pdfText(m.title)}) /Author (${pdfText(m.author)}) /Subject (${pdfText(m.subject)}) /Keywords (${pdfText(m.keywords.join(", "))}) /Creator (${pdfText(m.creator)}) /Producer (${pdfText(m.producer)}) /CreationDate (${pdfDate}) /ModDate (${pdfDate}) >>`);

    let out = "%PDF-1.4\n%âãÏÓ\n";
    const offsets = [];
    objects.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map(o => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
    out += `trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}

const xml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/* XMP: the metadata most tools read first. ASCII only, so its length in bytes is its length in characters. */
const ascii = s => String(s).normalize("NFKD").replace(/[^\x20-\x7e]/g, "");

function xmpPacket(m, iso) {
  return `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:xmp="http://ns.adobe.com/xap/1.0/" xmlns:pdf="http://ns.adobe.com/pdf/1.3/">
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${xml(ascii(m.title))}</rdf:li></rdf:Alt></dc:title>
<dc:creator><rdf:Seq><rdf:li>${xml(ascii(m.author))}</rdf:li></rdf:Seq></dc:creator>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${xml(ascii(m.subject))}</rdf:li></rdf:Alt></dc:description>
<dc:publisher><rdf:Bag><rdf:li>${xml(ascii(m.author))}</rdf:li></rdf:Bag></dc:publisher>
<xmp:CreatorTool>${xml(ascii(m.creator))}</xmp:CreatorTool>
<xmp:CreateDate>${iso}</xmp:CreateDate>
<pdf:Producer>${xml(ascii(m.producer))}</pdf:Producer>
<pdf:Keywords>${xml(ascii(m.keywords.join(", ")))}</pdf:Keywords>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
}
