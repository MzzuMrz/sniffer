/* The exported report: a valid PDF with Sniffer in its metadata (Info and XMP), the mark drawn on
   every page, the case's content and evidence, and the demo case labeled as fictional. */
import { describe, expect, it, vi } from "vitest";
import { api } from "../src/contract.js";
import { ICON_PATH } from "../src/components/Brand.jsx";
import { buildCaseReport, drawLaunchSpark } from "../src/lib/report.js";
import { PdfDoc, pdfText, wrap } from "../src/lib/pdf.js";

const text = bytes => String.fromCharCode(...bytes);

describe("the case report", () => {
  it("pins a build during refresh, includes signal-only evidence beyond 80 IDs, and omits localhost", async () => {
    const seen = [];
    const meta = { read_at: "2026-12-09T00:00:00Z", build_id: "old-build" };
    const ids = Array.from({ length: 128 }, (_, i) => `E-${String(i + 1).padStart(2, "0")}`).filter(id => id !== "E-79");
    const signature = "A".repeat(89);
    const source = {
      getCase: async () => ({ ok: true, data: { mint: "mint", modules: {} }, meta }),
      getModule: async (_id, m, opts) => {
        seen.push(opts.buildId);
        if (m === "security") return { ok: false, error: { message: "Unavailable check" }, meta };
        return { ok: true, data: m === "summary" ? { blocks: [{ level: "fact", items: [{ text: "Allocation", ev: [...ids, ids[0]] }] }] } : {}, meta };
      },
      getSignals: async (_id, opts) => {
        seen.push(opts.buildId);
        return { ok: true, data: { complete: true, items: [{ kind: "off", level: "fact", title: "Signal", ev: ["E-129"] }] }, meta };
      },
      getEvidence: async (_id, id, opts) => {
        seen.push(opts.buildId);
        return { ok: true, data: { id, at: "2026-12-09 00:00", text: "Recorded transfer", ref: `signature-${id}`, kind: "tx", ...(id === "E-129" ? { signatures: [signature, signature] } : {}) }, meta };
      },
    };
    const { bytes } = await buildCaseReport(source, { caseId: "fud", url: "http://127.0.0.1:5180" });
    const pdf = new TextDecoder("latin1").decode(bytes);
    expect(new Set(seen)).toEqual(new Set(["old-build"]));
    expect([...pdf.matchAll(/\((E-\d+) 2026-12-09/g)].map(m => m[1])).toEqual([...ids, "E-129"]);
    expect(pdf.match(/FACT Allocation \[[^\]]+\]/)?.[0]).toBe("FACT Allocation [E-01–E-78, E-80–E-128]");
    expect(pdf.split(`https://solscan.io/tx/${signature}`)).toHaveLength(2);
    expect(pdf).toContain("NOT READ: Module security: Unavailable check");
    expect(pdf).not.toContain("127.0.0.1");
    const getEvidence = source.getEvidence;
    source.getEvidence = async (...args) => args[1] === "E-80" ? { ok: false, error: { message: "Not found" } } : getEvidence(...args);
    await expect(buildCaseReport(source, { caseId: "fud" })).rejects.toThrow("Evidence E-80 could not be read");
    source.getEvidence = async (...args) => args[1] === "E-80" ? { ok: true, meta, data: { id: "E-79" } } : getEvidence(...args);
    await expect(buildCaseReport(source, { caseId: "fud" })).rejects.toThrow("Evidence E-80 returned a different ID");
    source.getEvidence = async (...args) => args[1] === "E-80" ? { ok: true, meta, data: { id: "E-80", signatures: [signature], movements: [{ signature: "B".repeat(88) }] } } : getEvidence(...args);
    await expect(buildCaseReport(source, { caseId: "fud" })).rejects.toThrow("movement from an uncited transaction");
    source.getModule = async () => ({ ok: true, data: {}, meta: { ...meta, build_id: "new-build" } });
    await expect(buildCaseReport(source, { caseId: "fud" })).rejects.toThrow(/build/i);
  });
  it("is a PDF with Sniffer as author, creator and producer, in the Info dictionary and in XMP", async () => {
    const { bytes, file } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true, url: "https://example.trycloudflare.com" });
    const pdf = text(bytes);
    expect(file).toBe("sniffer-case-0142-GRAIN.pdf");
    expect(pdf.startsWith("%PDF-1.4")).toBe(true);
    expect(pdf.trimEnd().endsWith("%%EOF")).toBe(true);
    expect(pdf).toContain("/Author (Sniffer)");
    expect(pdf).toContain("/Producer (Sniffer report)");
    expect(pdf).toContain("/Creator (Sniffer \\(https://example.trycloudflare.com\\))");
    expect(pdf).toContain("/Title (Sniffer case 0142 \u00b7 $GRAIN)");
    expect(pdf).toContain("<xmp:CreatorTool>Sniffer (https://example.trycloudflare.com)</xmp:CreatorTool>");
    expect(pdf).toContain("<dc:creator><rdf:Seq><rdf:li>Sniffer</rdf:li></rdf:Seq></dc:creator>");
    expect(pdf).toMatch(/\/Keywords \(Sniffer, Solana, case 0142, 7Gr4/);
  }, 20000);

  it("draws the mark on every page, says it was generated with Sniffer, and carries the case and its evidence", async () => {
    const { bytes } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true });
    const pdf = text(bytes);
    const pages = Number(/\/Count (\d+)/.exec(pdf)?.[1]);
    expect(pages).toBeGreaterThan(1);
    const cells = [...ICON_PATH.matchAll(/M\d+ \d+h\d+v1h-\d+z/g)].length;
    /* the mark in every page's header, plus the large one on the cover */
    expect((pdf.match(/ re f/g) || []).length).toBeGreaterThanOrEqual(cells * (pages + 1));
    expect((pdf.match(/\(page \d+ of \d+\) Tj/g) || []).length).toBe(pages);
    expect(pdf).toContain("Generated with Sniffer");
    expect(pdf).toContain("FICTIONAL DEMO DATA");
    expect(pdf).toContain("Holder connections");
    expect(pdf).toMatch(/\(E-0\d 2026-03-\d\d \d\d:\d\d UTC/);
  }, 20000);

  it("draws the holder map: the windows, the reasons on their wires, the cluster's frame, the loose holders", async () => {
    const { bytes } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true });
    const pdf = text(bytes);
    const holders = pdf.match(/BT \/F4 23 Tf[^\n]+\(Appendix B \/ Holder connections\) Tj/)?.index;
    const evidence = pdf.match(/BT \/F4 23 Tf[^\n]+\(Appendix D \/ Evidence\) Tj/)?.index;
    const map = pdf.slice(holders, evidence);
    expect(map).toContain("(cluster A \\(4 wallets\\) · 18.4%) Tj");
    expect(map).toContain("(No link found) Tj");
    expect(map).toContain("(shared funding) Tj");
    expect(map).toContain("(funder) Tj");
    /* A dotted wire for the weak link, solid ones for the facts, an arrowhead per directed end. */
    expect(map).toMatch(/\[0\.1 2\.6\] 0 d/);
    expect((map.match(/ h f/g) || []).length).toBeGreaterThanOrEqual(7);
    /* The map comes before the groups and the links that it draws. */
    expect(map.indexOf("(No link found) Tj")).toBeLessThan(map.indexOf("(Links) Tj"));
  }, 20000);

  it("is the detailed version: it carries what the screen leaves out", async () => {
    const { bytes } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true });
    const pdf = text(bytes);
    /* Findings are deduplicated; positive checks retain their evidence instead of a green tally. */
    expect(pdf).toContain("What the evidence establishes");
    expect(pdf).toContain("/BaseFont /Helvetica");
    expect(pdf).toContain("/Type /Outlines");
    expect(pdf).toContain("/Subtype /Link");
    expect(pdf).toContain("Freeze authority: Revoked");
    expect(pdf).toContain("Metadata: Immutable");
    expect(pdf).toContain("Mint authority: Revoked");
    /* Every launch of the deployer, the pattern's criterion and the documented connections. */
    expect(pdf).toContain("Tokens created by this address");
    expect(pdf).toContain("Documented connections");
    /* The social timeline, a deleted post said so, and the module's note. */
    expect(pdf).toContain("Posts against onchain events");
    expect(pdf).toContain("\\(deleted\\)"); /* parentheses escaped in the PDF string */
    /* A gap from a partial read is "not read", never "open". */
    expect(pdf).toContain("NOT READ");
    /* The evidence by id. */
    const listed = [...pdf.matchAll(/\((E-\d\d) 2026-/g)].map(m => m[1]);
    expect(listed).toEqual([...listed].sort());
  }, 20000);

  it("prints where the case opens, on the cover and in every footer, not only in the metadata", async () => {
    const { bytes } = await buildCaseReport(api, { caseId: api.DEMO_CASE, demo: true, url: "https://example.trycloudflare.com/" });
    const pdf = text(bytes);
    const pages = Number(/\/Count (\d+)/.exec(pdf)?.[1]);
    expect(pdf).toContain("Open the case, with every piece of evidence: https://example.trycloudflare.com/?case=0142");
    expect((pdf.match(/\(Generated with Sniffer \u00b7 https:\/\/example\.trycloudflare\.com\/\?case=0142\) Tj/g) || []).length).toBe(pages);
  }, 20000);

  it("writes text the PDF fonts can show: escapes, WinAnsi, plain stand-ins, and wraps long words", () => {
    expect(pdfText("a (b) \\ c")).toBe("a \\(b\\) \\\\ c");
    expect(pdfText("5Lf1…a9F3 → 8eZ1")).toBe("5Lf1\u0085a9F3 -> 8eZ1");
    expect(pdfText("漢")).toBe("?");
    expect(wrap("one two three", 7)).toEqual(["one two", "three"]);
    expect(wrap("x".repeat(12), 5)).toEqual(["xxxxx", "xxxxx", "xx"]);
  });

  it("draws each launch's first 30 days under its line when its market history was read (C35)", async () => {
    const chart = { window_days: 30, points: [[0, 1000], [1, 400], [10, 50]], peak_day: 0, last_active_day: 10, pool_url: "https://www.geckoterminal.com/solana/pools/POOL", read_at: "2026-12-02T06:00:00Z" };
    const withChart = {
      ...api,
      async getModule(id, m) {
        const res = await api.getModule(id, m);
        if (m !== "deployer" || !res.ok) return res;
        return { ...res, data: { ...res.data, launches: res.data.launches.map((l, i) => (i === 0 ? { ...l, chart } : l)) } };
      }
    };
    const { bytes } = await buildCaseReport(withChart, { caseId: api.DEMO_CASE, demo: true });
    const pdf = text(bytes);
    const printed = [...pdf.matchAll(/\(([^()]*)\) Tj/g)].map(m => m[1]).join(" ");
    expect(printed).toContain("First 30 days: trades on 3 days, peak on day 0, last active on day 10 · pool on GeckoTerminal");
  }, 20000);

  it("keeps a long chart description inside the page and leaves room for the next row", () => {
    const doc = new PdfDoc({ title: "Layout check", author: "Sniffer", subject: "", keywords: [], creator: "Sniffer", producer: "Sniffer" });
    const at = vi.spyOn(doc, "textAt");
    drawLaunchSpark(doc, { window_days: 30, points: [[0, 1000]], peak_day: 127, last_active_day: 130, pool_url: "https://www.geckoterminal.com/solana/pools/POOL" });
    expect(at.mock.calls.length).toBeGreaterThan(1);
    for (const [x, y, line, options] of at.mock.calls) {
      expect(x + line.length * options.size * 0.6).toBeLessThanOrEqual(doc.margin + doc.width);
      expect(y).toBeGreaterThan(doc.y);
    }
    expect(at.mock.calls.map(c => c[2]).join(" ")).toBe("First 30 days: trades on 1 day, peak on day 127, last active on day 130 · pool on GeckoTerminal");
  });
});
