/* The exported report: a valid PDF with Threadline in its metadata (Info and XMP), the mark drawn on
   every page, the case's content and evidence, and the demo case labeled as fictional. */
import { describe, expect, it } from "vitest";
import { api } from "../src/contract.js";
import { ICON_PATH } from "../src/components/Brand.jsx";
import { buildCaseReport } from "../src/lib/report.js";
import { pdfText, wrap } from "../src/lib/pdf.js";

const text = bytes => String.fromCharCode(...bytes);

describe("the case report", () => {
  it("is a PDF with Threadline as author, creator and producer, in the Info dictionary and in XMP", async () => {
    const { bytes, file } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true, url: "https://example.trycloudflare.com" });
    const pdf = text(bytes);
    expect(file).toBe("threadline-case-0142-GRAIN.pdf");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("/Author (Threadline)");
    expect(pdf).toContain("/Producer (Threadline report)");
    expect(pdf).toContain("/Creator (Threadline \\(https://example.trycloudflare.com\\))");
    expect(pdf).toContain("/Title (Threadline case 0142 \u00b7 $GRAIN)");
    expect(pdf).toContain("<xmp:CreatorTool>Threadline (https://example.trycloudflare.com)</xmp:CreatorTool>");
    expect(pdf).toContain("<dc:creator><rdf:Seq><rdf:li>Threadline</rdf:li></rdf:Seq></dc:creator>");
    expect(pdf).toMatch(/\/Keywords \(Threadline, Solana, case 0142, 7Gr4/);
  }, 20000);

  it("draws the mark on every page, says it was generated with Threadline, and carries the case and its evidence", async () => {
    const { bytes } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true });
    const pdf = text(bytes);
    const pages = Number(/\/Count (\d+)/.exec(pdf)?.[1]);
    expect(pages).toBeGreaterThan(1);
    const cells = [...ICON_PATH.matchAll(/M\d+ \d+h\d+v1h-\d+z/g)].length;
    /* the mark in every page's header, plus the large one on the cover */
    expect((pdf.match(/ re f/g) || []).length).toBeGreaterThanOrEqual(cells * (pages + 1));
    expect((pdf.match(/\(page \d+ of \d+\) Tj/g) || []).length).toBe(pages);
    expect(pdf).toContain("Generated with Threadline");
    expect(pdf).toContain("FICTIONAL DEMO DATA");
    expect(pdf).toContain("Holder connections");
    expect(pdf).toMatch(/\(E-0\d 2026-03-\d\d \d\d:\d\d UTC/);
  }, 20000);

  it("prints where the case opens, on the cover and in every footer, not only in the metadata", async () => {
    const { bytes } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true, url: "https://example.trycloudflare.com/" });
    const pdf = text(bytes);
    const pages = Number(/\/Count (\d+)/.exec(pdf)?.[1]);
    expect(pdf).toContain("Open the case, with every piece of evidence: https://example.trycloudflare.com/?case=0142");
    expect((pdf.match(/\(Generated with Threadline \u00b7 https:\/\/example\.trycloudflare\.com\/\?case=0142\) Tj/g) || []).length).toBe(pages);
  }, 20000);

  it("writes text the PDF fonts can show: escapes, WinAnsi, plain stand-ins, and wraps long words", () => {
    expect(pdfText("a (b) \\ c")).toBe("a \\(b\\) \\\\ c");
    expect(pdfText("5Lf1…a9F3 → 8eZ1")).toBe("5Lf1\u0085a9F3 -> 8eZ1");
    expect(pdfText("漢")).toBe("?");
    expect(wrap("one two three", 7)).toEqual(["one two", "three"]);
    expect(wrap("x".repeat(12), 5)).toEqual(["xxxxx", "xxxxx", "xx"]);
  });
});
