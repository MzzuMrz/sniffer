import { describe, expect, it } from "vitest";
import { PdfDoc, textWidth, wrapPoints } from "../src/lib/pdf.js";

const metadata = { title: "Case", author: "Sniffer", subject: "Evidence", keywords: [], creator: "Sniffer", producer: "Sniffer report", font: "sans", evidenceLinks: true };
const binary = bytes => Array.from(bytes, b => String.fromCharCode(b)).join("");

describe("PDF reading and audit paths", () => {
  it("measures both proportional fonts and long identifiers before wrapping", () => {
    expect(textWidth("iiii", 11)).toBeLessThan(textWidth("WWWW", 11));
    for (const font of ["mono", "sans"]) for (const bold of [false, true]) {
      const lines = wrapPoints("Evidence E-16 → " + "W".repeat(90) + " (same transaction)", 150, { size: 11, font, bold });
      expect(lines.length).toBeGreaterThan(1);
      for (const line of lines) expect(textWidth(line, 11, font, bold)).toBeLessThanOrEqual(150);
    }
  });

  it("links evidence to a real page, preserves UTF-8 attachments and writes byte-accurate offsets", () => {
    const doc = new PdfDoc(metadata);
    doc.text("A cited movement [E-16].");
    doc.addPage();
    doc.anchor("E-16", "Evidence E-16");
    doc.text("Canonical transaction", { url: "https://solscan.io/tx/example" });
    const csv = '"id","raw","label"\r\n"E-16","14787198341","Etrj…SJRX"';
    doc.attach("ledger.csv", csv, "Amounts in lamports");
    const bytes = doc.build(), pdf = binary(bytes);
    const dest = /\/Dest \[(\d+) 0 R \/XYZ/.exec(pdf)?.[1];
    expect(dest).toBeDefined();
    expect(pdf).toContain(`${dest} 0 obj\n<< /Type /Page `);
    expect(pdf).toContain("/URI (https://solscan.io/tx/example)");
    expect(pdf).toContain("/Type /Outlines");
    expect(pdf).toContain("/F (ledger.csv)");
    const fileStream = /\/Type \/EmbeddedFile[^\n]+\/Length (\d+)[^\n]+\nstream\n/.exec(pdf);
    expect(fileStream).not.toBeNull();
    const start = fileStream.index + fileStream[0].length;
    expect(new TextDecoder().decode(bytes.slice(start, start + Number(fileStream[1])))).toBe(csv);
    const xref = Number(/startxref\n(\d+)/.exec(pdf)?.[1]);
    expect(pdf.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...pdf.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map(m => Number(m[1]));
    expect(offsets.length).toBeGreaterThan(10);
    offsets.forEach((offset, i) => expect(pdf.slice(offset).startsWith(`${i + 1} 0 obj\n`)).toBe(true));
  });
});
