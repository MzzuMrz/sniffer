import { getBase58Decoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import type { CaseAnalysis } from "../domain/analysis.js";
import type { CaseFacts, HistoryRead, TransactionFact } from "../domain/facts.js";
import { grainFacts, SIG, W } from "../domain/fixtures/grain.js";
import { presentCase } from "../presenters/index.js";
import { analyzeCase, leavesIncomplete } from "./analyze.js";

/*
 * The trace over facts that are not everything there is (live mode): `history_reads` says which
 * stretch of each wallet's history was read, and the trace only concludes over that. Every place it
 * stops is a gap with its reason; a stop by our own limits (history not read, the depth) leaves the
 * funding module partial, and no cut trace is presented as complete. The facts are copies of GRAIN.
 */

const base58 = getBase58Decoder();
const bytes = (seed: number, length: number) => Uint8Array.from({ length }, (_, i) => (seed * 37 + i * 11 + 1) % 256);
const address = (seed: number): string => base58.decode(bytes(seed, 32));
const signature = (seed: number): string => base58.decode(bytes(seed + 1000, 64));

const READ_AT = "2026-10-19T14:30:00Z";
const read = (wallet: string, from: string | null = null, to: string | null = null): HistoryRead => ({ wallet, from, to, source: "helius-history", read_at: READ_AT });

/** Every address the facts name. */
function addresses(facts: CaseFacts): string[] {
  const all = new Set<string>([facts.token.creator, ...facts.wallets.map(w => w.address), ...facts.holdings.map(h => h.owner)]);
  for (const tx of facts.transactions) {
    for (const m of tx.moves) {
      all.add(m.from);
      all.add(m.to);
    }
  }
  return [...all];
}

/** GRAIN as live facts: every history read in full, except what `edit` changes. */
function open(edit: (facts: CaseFacts, reads: Map<string, HistoryRead[]>) => void = () => undefined): CaseFacts {
  const facts = structuredClone(grainFacts());
  const reads = new Map(addresses(facts).map(a => [a, [read(a)]]));
  edit(facts, reads);
  return { ...facts, history_reads: [...reads.values()].flat() };
}

const drop = (facts: CaseFacts, ...signatures: string[]) => {
  facts.transactions = facts.transactions.filter(t => !signatures.includes(t.signature));
};

function transfer(seed: number, at: string, from: string, to: string, lamports: string): TransactionFact {
  return { signature: signature(seed), at, slot: 400_000_000 + seed, kind: "transfer", fee_payer: from, fee_lamports: 5000, moves: [{ from, to, asset: "SOL", raw: lamports }], source: "helius-history", read_at: READ_AT };
}

const traceGaps = (a: CaseAnalysis) => a.gaps.filter(g => g.kind === "trace_end");
const reasons = (a: CaseAnalysis) => traceGaps(a).map(g => g.reason);
const SOL = 1_000_000_000n;

/** A cut trace never looks complete: an incomplete cut leaves funding partial, and the module says why. */
function expectCutsVisible(analysis: CaseAnalysis, facts: CaseFacts): void {
  const incomplete = analysis.gaps.filter(g => g.module === "funding" && leavesIncomplete(g));
  const presented = presentCase({ facts, analysis, view: null, saved: [] }).modules.funding;
  expect(analysis.modules.funding).toBe(incomplete.length > 0 ? "partial" : "ready");
  expect(presented.partial).toBe(incomplete.length > 0);
  for (const gap of incomplete) expect(presented.gaps.map(g => g.text)).toContain(gap.module_text ?? gap.text);
  /* Every hop where the trace stops says so: an `end` tag, or the note of a service withdrawal. */
  const hops = (presented.payload["groups"] as { hops: { tags: string[]; note?: string; fromNote?: string }[] }[]).flatMap(g => g.hops);
  const ending = analysis.hops.filter(h => h.ends !== undefined);
  const shown = hops.filter(h => h.tags.includes("end") || h.fromNote === "known service");
  expect(shown.length).toBeGreaterThanOrEqual(ending.length);
  /* A history the trace asked for is a not_read cut, and the other way around. */
  expect(analysis.needs.length > 0).toBe(reasons(analysis).includes("not_read"));
}

describe("trace over history that was read (live facts)", () => {
  it("with every history read in full, concludes exactly what the closed world does", () => {
    const closed = analyzeCase(grainFacts());
    const live = analyzeCase(open());
    expect(live.gaps).toEqual(closed.gaps);
    expect(live.hops).toEqual(closed.hops);
    expect(live.modules).toEqual(closed.modules);
    expect(live.needs).toEqual([]);
  });

  it("a funder whose earlier history was not read is a not_read cut, never 'no inflow', and the module is partial", () => {
    const facts = open((f, reads) => {
      drop(f, SIG.E01, SIG.E02);
      reads.set(W.funder, [read(W.funder, "2026-03-12T00:00:00Z")]);
    });
    const analysis = analyzeCase(facts);
    const cut = traceGaps(analysis).find(g => g.reason === "not_read");
    expect(cut?.text).toBe("Funding of 5Lf1…a9F3 before 03-12 is not read: no inflow of SOL is in the part of its history that was read.");
    expect(reasons(analysis)).not.toContain("no_inflow");
    expect(reasons(analysis)).not.toContain("service_exchange");
    expect(analysis.needs).toEqual([{ wallet: W.funder, direction: "in", at: "2026-03-12T00:00:00Z" }]);
    expect(analysis.modules.funding).toBe("partial");
    expectCutsVisible(analysis, facts);
  });

  it("says 'no inflow' only over history read back to the wallet's first transaction", () => {
    const facts = open(f => drop(f, SIG.E01, SIG.E02));
    const analysis = analyzeCase(facts);
    expect(reasons(analysis)).toContain("no_inflow");
    expect(reasons(analysis)).not.toContain("not_read");
  });

  it("asks for more history when the inflows read do not cover what the wallet sent on", () => {
    const facts = open((f, reads) => {
      drop(f, SIG.E01, SIG.E02);
      f.transactions.push(transfer(1, "2026-03-12T09:00:00Z", address(1), W.funder, (2n * SOL).toString()));
      reads.set(W.funder, [read(W.funder, "2026-03-12T08:00:00Z")]);
      reads.set(address(1), [read(address(1))]);
    });
    const analysis = analyzeCase(facts);
    expect(traceGaps(analysis).map(g => g.text)).toContain("Funding of 5Lf1…a9F3 before 03-12 is not read: the inflows read do not cover what it sent on.");
    expect(analysis.needs).toContainEqual({ wallet: W.funder, direction: "in", at: "2026-03-12T08:00:00Z" });
    expectCutsVisible(analysis, facts);
  });

  it("funds that leave through a bridge end the trace with a gap: visibility ends there", () => {
    const facts = open();
    const analysis = analyzeCase(facts);
    const gap = traceGaps(analysis).find(g => g.reason === "service_bridge");
    expect(gap?.overview_text).toBe("Destination of 91 SOL bridged out on 04-02. Visibility ends at the bridge.");
    const hop = analysis.hops.find(h => h.to === W.bridge);
    expect(hop).toMatchObject({ kind: "bridge", ends: gap?.id });
    /* Nothing is traced past the bridge. */
    expect(analysis.hops.some(h => h.from === W.bridge)).toBe(false);
    const presented = presentCase({ facts, analysis, view: null, saved: [] }).modules.funding.payload;
    const shown = (presented["groups"] as { hops: { to: string; tags: string[]; note?: string }[] }[]).flatMap(g => g.hops).find(h => h.to === "Bridge deposit");
    expect(shown?.tags).toEqual(["transfer", "end"]);
    expect(shown?.note).toBe("destination chain and address not resolved");
    expectCutsVisible(analysis, facts);
  });

  it("funds that came in through a bridge end the backward trace with a gap that names the bridge", () => {
    const facts = open(f => {
      const wallet = f.wallets.find(w => w.address === W.exchange7);
      if (wallet !== undefined) wallet.labels = [{ label: "Wormhole (Wrapped Token Transfers)", category: "bridge", label_source: "bridge-registry", read_at: READ_AT }];
    });
    const analysis = analyzeCase(facts);
    const gap = traceGaps(analysis).find(g => g.reason === "service_bridge" && g.rule === "trace.backward");
    expect(gap?.text).toBe(
      "The deployer's funding ends at Wormhole (Wrapped Token Transfers): the funds came in through a bridge, and where they were on the other chain is not visible from Solana.",
    );
    expect(analysis.modules.funding).toBe("ready");
  });

  it("forward, the trace follows the funds hop by hop and stops at its depth with a gap; the module is partial", () => {
    const [a, b, c, d] = [address(11), address(12), address(13), address(14)];
    const facts = open((f, reads) => {
      f.transactions.push(
        transfer(11, "2026-04-03T10:00:00Z", W.subject, a, (5n * SOL).toString()),
        transfer(12, "2026-04-04T10:00:00Z", a, b, (4n * SOL).toString()),
        transfer(13, "2026-04-05T10:00:00Z", b, c, (3n * SOL).toString()),
        transfer(14, "2026-04-06T10:00:00Z", c, d, (2n * SOL).toString()),
      );
      for (const w of [a, b, c, d]) reads.set(w, [read(w)]);
    });
    const analysis = analyzeCase(facts);
    const forward = analysis.hops.filter(h => [a, b, c].includes(h.to)).map(h => [h.from, h.to, h.ends === undefined ? "" : "ends"]);
    expect(forward).toEqual([
      [W.subject, a, ""],
      [a, b, ""],
      [b, c, "ends"],
    ]);
    expect(analysis.hops.some(h => h.from === c)).toBe(false);
    expect(traceGaps(analysis).find(g => g.reason === "depth")?.text).toBe(
      `Where ${c.slice(0, 4)}…${c.slice(-4)} sent the 3 SOL it received from ${b.slice(0, 4)}…${b.slice(-4)} on 04-05 is not traced: the trace stops after 3 hops.`,
    );
    expect(analysis.modules.funding).toBe("partial");
    expectCutsVisible(analysis, facts);
  });

  it("outflows after what was read are a not_read cut, with the history to read", () => {
    const facts = open((f, reads) => {
      drop(f, SIG.E15);
      reads.set(W.subject, [read(W.subject, null, "2026-03-20T00:00:00Z")]);
    });
    const analysis = analyzeCase(facts);
    expect(traceGaps(analysis).map(g => g.text)).toContain("Where 9cTe…4b7W's SOL went after 03-20 is not read.");
    expect(analysis.needs).toContainEqual({ wallet: W.subject, direction: "out", at: "2026-03-20T00:00:00Z" });
    expect(analysis.modules.funding).toBe("partial");
    expectCutsVisible(analysis, facts);
  });

  it("many wallets whose outflows were not read are one gap that names the first three, and each is asked for", () => {
    const starts = [W.deployer, W.subject, W.w2, W.w3, W.w4];
    const facts = open((f, reads) => {
      drop(f, SIG.E15);
      for (const w of starts) reads.set(w, [read(w, null, "2026-03-20T00:00:00Z")]);
    });
    const analysis = analyzeCase(facts);
    const cuts = traceGaps(analysis).filter(g => g.reason === "not_read");
    expect(cuts).toHaveLength(1);
    expect(cuts[0]?.text).toMatch(/^Where 5 wallets sent their SOL after the part of their history that was read is not read: .+ \(after 03-20\), .+ \(after 03-20\), .+ \(after 03-20\) and 2 more\.$/);
    expect(analysis.needs.filter(n => n.direction === "out").map(n => n.wallet).sort()).toEqual([...starts].sort());
    expectCutsVisible(analysis, facts);
  });

  it("an account a program controls ends the trace with its own gap, without reading it", () => {
    const facts = open(f => {
      const hop = f.wallets.find(w => w.address === W.hop);
      const label = { label: "program-controlled address (no private key)", category: "program", label_source: "onchain-account-owner", read_at: READ_AT };
      if (hop !== undefined) hop.labels = [label];
      else f.wallets.push({ address: W.hop, labels: [label] });
    });
    const analysis = analyzeCase(facts);
    const gap = traceGaps(analysis).find(g => g.reason === "program");
    expect(gap?.text).toBe(
      "The deployer's funding comes from 8eZ1…44dQ, program-controlled address (no private key): the trace stops at the program boundary. Its beneficiaries and withdrawal conditions require a separate account read.",
    );
    expect(reasons(analysis)).not.toContain("service_exchange");
    expectCutsVisible(analysis, facts);
  });

  it("follows the five largest transfers out of a wallet and leaves the rest as one gap", () => {
    const facts = open((f, reads) => {
      for (let i = 0; i < 8; i += 1) {
        const to = address(30 + i);
        f.transactions.push(transfer(30 + i, `2026-04-03T1${i}:00:00Z`, W.subject, to, ((10n - BigInt(i)) * SOL).toString()));
        reads.set(to, [read(to)]);
      }
    });
    const analysis = analyzeCase(facts);
    const followed = analysis.hops.filter(h => h.from === W.subject && h.kind === "transfer" && h.ends === undefined);
    expect(followed).toHaveLength(5);
    expect(traceGaps(analysis).map(g => g.text)).toContain("3 transfers from 9cTe…4b7W after 03-12 (12 SOL in total) are not followed.");
    expectCutsVisible(analysis, facts);
  });
});
