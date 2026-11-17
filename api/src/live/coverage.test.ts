import { describe, expect, it } from "vitest";
import type { CaseFacts } from "../domain/facts.js";
import { grainFacts } from "../domain/fixtures/grain.js";
import { analyzeCase } from "../engine/analyze.js";
import { violations } from "../text/policy.js";
import { beyondTopHolders } from "./live-source.js";

/*
 * What the case does not read is said, never implied (audit of 2026-11-17): links and funding are read
 * for the largest holders only, so a holder list longer than that leaves an open gap with how many
 * holders and how much of the supply were not read. "No group" among the largest is not "no group".
 */

const READ_AT = "2026-11-17T10:00:00Z";
const holder = (n: number, raw: bigint) => ({ owner: `Ho1der${String(n).padStart(2, "0")}11111111111111111111111111111111`.slice(0, 44), raw: String(raw), source: "helius-rpc", read_at: READ_AT });

describe("holders past the largest ones", () => {
  it("are an open gap of holders that says how many and how much of the supply", () => {
    /* 25 holders, largest first: the 5 past the top 20 hold 5 × 1,000 of 1,000,000 = 0.5%. */
    const holdings = Array.from({ length: 25 }, (_, i) => holder(i, i < 20 ? 49_750n : 1_000n));
    const reads = beyondTopHolders(holdings, "1000000", 20, READ_AT);
    expect(reads).toEqual([
      {
        module: "holders",
        what: "the activity of the 5 smaller holders (0.5% of the supply together)",
        outcome: "not_queried",
        detail: "the case reads links and funding for the 20 largest holders, so a group among smaller holders would not show here",
        source: expect.any(String),
        read_at: READ_AT,
      },
    ]);
    for (const read of reads) expect(violations(`${read.what} ${read.detail}`)).toEqual([]);
  });

  it("say nothing when every holder was read", () => {
    expect(beyondTopHolders([holder(1, 10n), holder(2, 5n)], "15", 20, READ_AT)).toEqual([]);
  });

  it("leave the holders module ready, with the gap open (it is coverage, not a failure)", () => {
    const facts: CaseFacts = grainFacts();
    const extra = beyondTopHolders(Array.from({ length: 22 }, (_, i) => holder(i, 1n)), "100", 20, READ_AT);
    const analysis = analyzeCase({ ...facts, source_reads: [...facts.source_reads, ...extra] });
    const gap = analysis.gaps.find(g => g.text.includes("smaller holders"));
    expect(gap).toMatchObject({ module: "holders", kind: "unverifiable", tag: "open" });
    expect(gap?.text).toBe(
      "The activity of the 2 smaller holders (2.0% of the supply together) was not read: the case reads links and funding for the 20 largest holders, so a group among smaller holders would not show here.",
    );
    expect(analysis.modules["holders"]).toBe("ready");
  });
});
