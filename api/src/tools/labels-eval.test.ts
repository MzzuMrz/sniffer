import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { short } from "../format/index.js";
import {
  DEFAULT_LABELS,
  displayTypes,
  evaluateCase,
  formatReport,
  labelFileSchema,
  pairKey,
  parseArgs,
  precision,
  predictionsFromApi,
  readLabels,
  recall,
  selectLabels,
  toPrediction,
  total,
  type LabelFile,
} from "./labels-eval.js";

/* Four wallets (valid-looking base58, 44 characters) and the map's keys for them. */
const A = "AAAA1111111111111111111111111111111111111aaa";
const B = "BBBB2222222222222222222222222222222222222bbb";
const C = "CCCC3333333333333333333333333333333333333ccc";
const D = "DDDD4444444444444444444444444444444444444ddd";
const E = "EEEE5555555555555555555555555555555555555eee";
const MINT = "MiNT9999999999999999999999999999999999999pmp";

const ev = [{ kind: "sol_transfer", signature: "sig" }];
const pair = (id: string, a: string, b: string, expect: "link" | "no_link") => ({
  id,
  a,
  b,
  a_short: short(a),
  b_short: short(b),
  expect,
  ...(expect === "link" ? { type: "funding", min_level: "fact" } : {}),
  category: expect === "link" ? "direct_sol" : "dust",
  why: `${id} why`,
  evidence: ev,
});

const fixture = (status: "proposed" | "reviewed" = "proposed"): LabelFile =>
  labelFileSchema.parse({
    case_id: "9001",
    mint: MINT,
    symbol: "TEST",
    status,
    criteria_version: "labels-v1",
    pairs: [
      pair("9001-01", A, B, "link"), // predicted as fact, stored the other way round (B -> A)
      pair("9001-02", A, C, "link"), // predicted only as weak
      pair("9001-03", B, D, "link"), // not predicted
      pair("9001-04", C, D, "no_link"), // predicted as weak (dust)
      pair("9001-05", A, E, "no_link"), // predicted as indication
      pair("9001-06", D, E, "no_link"), // not predicted
    ],
  });

const prediction = toPrediction({
  nodes: { [short(A)]: {}, [short(B)]: {}, [short(C)]: {}, [short(D)]: {} },
  links: [
    { from: short(B), to: short(A), level: "fact", type: "Funding" },
    { from: short(A), to: short(C), level: "weak", type: "Timing only" },
    { from: short(D), to: short(C), level: "weak", type: "Token transfer" },
    { from: short(E), to: short(A), level: "indication", type: "Token transfer" },
    /* A link between wallets nobody labeled counts for nothing. */
    { from: short(C), to: short(B), level: "fact", type: "Funding" },
  ],
});

describe("labels-eval metrics", () => {
  it("matches a pair in either direction", () => {
    expect(pairKey("x", "y")).toBe(pairKey("y", "x"));
    const result = evaluateCase(fixture(), prediction);
    expect(result.fn.any.map(m => m.id)).not.toContain("9001-01");
    expect(result.counts.any.tp).toBeGreaterThanOrEqual(1);
  });

  it("matches a wallet whose node key the map lengthened to tell it from a look-alike (hardening-3)", () => {
    const longA = `${A.slice(0, 6)}…${A.slice(-6)}`;
    const longB = `${B.slice(0, 5)}…${B.slice(-5)}`;
    const lengthened = toPrediction({
      nodes: { [longA]: {}, [longB]: {}, [short(C)]: {}, [short(D)]: {} },
      links: [{ from: longB, to: longA, level: "fact", type: "Funding" }],
    });
    const result = evaluateCase(fixture(), lengthened);
    expect(result.fn.any.map(m => m.id)).not.toContain("9001-01");
    expect(result.fn.any.find(m => m.id === "9001-03")?.in_map).toEqual({ a: true, b: true });
  });

  it("counts any predicted link, weak included", () => {
    const r = evaluateCase(fixture(), prediction);
    expect(r.counts.any).toEqual({ tp: 2, fp: 2, fn: 1, tn: 1 });
    expect(r.fp.any.map(m => m.id)).toEqual(["9001-04", "9001-05"]);
    expect(r.fn.any.map(m => m.id)).toEqual(["9001-03"]);
    expect(precision(r.counts.any)).toBe(0.5);
    expect(recall(r.counts.any)).toBeCloseTo(2 / 3);
  });

  it("drops weak links in the non-weak variant: they never join a group", () => {
    const r = evaluateCase(fixture(), prediction);
    expect(r.counts.non_weak).toEqual({ tp: 1, fp: 1, fn: 2, tn: 2 });
    expect(r.fp.non_weak.map(m => m.id)).toEqual(["9001-05"]);
    expect(r.fn.non_weak.map(m => m.id)).toEqual(["9001-02", "9001-03"]);
    expect(precision(r.counts.non_weak)).toBe(0.5);
    expect(recall(r.counts.non_weak)).toBeCloseTo(1 / 3);
  });

  it("says which side of a miss is not on the map, and what was predicted", () => {
    const r = evaluateCase(fixture(), prediction);
    const fp = r.fp.non_weak[0];
    expect(fp?.in_map).toEqual({ a: true, b: false });
    expect(fp?.predicted).toEqual(["indication · Token transfer"]);
  });

  it("flags a true positive below the expected level or with another type", () => {
    const file = fixture();
    const first = file.pairs[0];
    if (first === undefined) throw new Error("fixture has pairs");
    const tokenPair = { ...first, type: "token_transfer" as const, min_level: "fact" as const };
    const r = evaluateCase({ ...file, pairs: [tokenPair] }, prediction);
    expect(r.mismatches).toEqual([{ id: "9001-01", a_short: short(A), b_short: short(B), expected: "fact+ · token_transfer", predicted: "fact · Funding" }]);
    expect(displayTypes("Token transfer, now empty")).toEqual(["token_transfer"]);
    expect(displayTypes("Timing only")).toEqual(["timing", "shared_service"]);
  });

  it("has no precision or recall without the pairs that define them", () => {
    expect(precision({ tp: 0, fp: 0, fn: 3, tn: 1 })).toBeNull();
    expect(recall({ tp: 0, fp: 2, fn: 0, tn: 1 })).toBeNull();
  });

  it("adds cases and keeps proposed files out when only reviewed ones are asked for", () => {
    const proposed = fixture("proposed");
    const reviewed = { ...fixture("reviewed"), case_id: "9002" };
    const picked = selectLabels([proposed, reviewed], true);
    expect(picked.used.map(f => f.case_id)).toEqual(["9002"]);
    expect(picked.skipped.map(f => f.case_id)).toEqual(["9001"]);
    expect(selectLabels([proposed, reviewed], false).used).toHaveLength(2);
    const results = [evaluateCase(proposed, prediction), evaluateCase(reviewed, prediction)];
    expect(total(results).non_weak).toEqual({ tp: 2, fp: 2, fn: 4, tn: 4 });
    const report = formatReport(results, picked, "fixture");
    expect(report).toContain("1 reviewed (6 pairs), 1 proposed (6 pairs)");
    expect(report).toContain("Skipped (not reviewed): 9001.");
    expect(report).toContain("9001-03");
  });

  it("rejects a label file whose short forms do not match its addresses, or a link without its type", () => {
    const bad = { ...pair("9001-01", A, B, "link"), b_short: "BBBB…xxxx" };
    expect(labelFileSchema.safeParse({ ...fixture(), pairs: [bad] }).success).toBe(false);
    const { type: _type, ...untyped } = pair("9001-01", A, B, "link");
    expect(labelFileSchema.safeParse({ ...fixture(), pairs: [untyped] }).success).toBe(false);
    const twice = [pair("9001-01", A, B, "link"), pair("9001-02", B, A, "no_link")];
    expect(labelFileSchema.safeParse({ ...fixture(), pairs: twice }).success).toBe(false);
  });

  it("takes exactly one prediction source", () => {
    expect(parseArgs(["--db", "postgres://x/y", "--reviewed-only", "--case", "1017"])).toMatchObject({ db: "postgres://x/y", reviewedOnly: true, cases: ["1017"] });
    expect(() => parseArgs([])).toThrow(/exactly one/);
    expect(() => parseArgs(["--db", "a", "--api", "b"])).toThrow(/exactly one/);
  });

  it("reads the holders payload from the API envelope", async () => {
    const server = createServer((req, res) => {
      const found = req.url === "/cases/9001/modules/holders";
      res.writeHead(found ? 200 : 404, { "content-type": "application/json" });
      res.end(JSON.stringify(found ? { ok: true, data: { nodes: { [short(A)]: {} }, links: [{ from: short(A), to: short(B), level: "fact", type: "Funding" }] }, error: null, meta: {} } : { ok: false, data: null, error: { code: "not_found" }, meta: {} }));
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      const found = await predictionsFromApi(`http://127.0.0.1:${port}/`, ["9001", "9002"]);
      expect([...found.keys()]).toEqual(["9001"]);
      expect(found.get("9001")?.links).toHaveLength(1);
    } finally {
      server.close();
    }
  });

  it("parses every label file in docs/backend/labels", () => {
    const files = readLabels(DEFAULT_LABELS);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) expect(file.pairs.length).toBeGreaterThan(0);
  });
});
