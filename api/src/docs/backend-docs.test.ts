import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadCaseFiles, type CaseFile } from "../domain/case-file.js";

/*
 * Checks the backend docs that carry data or obligations:
 *  - docs/backend/cases.md: the domain data of test cases B and C must add up (no wallet spends
 *    what it did not receive, holdings match the transfers, nothing dated after the cutoff) and must
 *    respect the evidence rules the engine will enforce.
 *  - docs/backend/backlog.md: every evidence rule has a story and a named test.
 */

const DOCS = new URL("../../../docs/backend/", import.meta.url);
const readDoc = (name: string) => readFileSync(new URL(name, DOCS), "utf8");

type CaseData = CaseFile;

function loadCases(): CaseData[] {
  return loadCaseFiles(readDoc("cases.md"));
}

/** Every string under `value` that looks like an ISO instant, with its path. */
function isoStrings(value: unknown, path = "$", out: [string, string][] = []): [string, string][] {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) out.push([path, value]);
  else if (Array.isArray(value)) value.forEach((v, i) => isoStrings(v, `${path}[${i}]`, out));
  else if (typeof value === "object" && value !== null) for (const [k, v] of Object.entries(value)) isoStrings(v, `${path}.${k}`, out);
  return out;
}

/** Replays the transactions and returns every overdraft and the final balances of tracked wallets. */
function replay(data: CaseData) {
  const external = new Set(data.wallets.filter(w => w.external).map(w => w.address));
  const balances = new Map<string, bigint>();
  const overdrafts: string[] = [];
  const key = (address: string, asset: string) => `${address}|${asset}`;
  const add = (address: string, asset: string, delta: bigint) => {
    if (external.has(address)) return;
    const next = (balances.get(key(address, asset)) ?? 0n) + delta;
    balances.set(key(address, asset), next);
    if (next < 0n) overdrafts.push(`${address} goes to ${next} ${asset}`);
  };
  for (const tx of [...data.transactions].sort((a, b) => a.slot - b.slot)) {
    /* Debits first: a wallet cannot pay with what the same transaction is about to give it. */
    add(tx.fee_payer, "SOL", -BigInt(tx.fee_lamports));
    for (const move of tx.moves) add(move.from, move.asset, -BigInt(move.raw));
    for (const move of tx.moves) add(move.to, move.asset, BigInt(move.raw));
  }
  return { overdrafts, balance: (address: string, asset: string) => balances.get(key(address, asset)) ?? 0n, external };
}

const cases = loadCases();
const byCase = (id: "B" | "C") => {
  const found = cases.find(c => c.case === id);
  if (!found) throw new Error(`case ${id} is missing from cases.md`);
  return found;
};
const FORBIDDEN = /\b(scam|scammer|rug|rugged|rugpull|insider|insiders)\b/i;

describe("cases.md: the numbers add up", () => {
  it("has the data of cases B and C", () => {
    expect(cases.map(c => c.case).sort()).toEqual(["B", "C"]);
  });

  describe.each(["B", "C"] as const)("case %s", id => {
    const data = byCase(id);
    const wallets = new Map(data.wallets.map(w => [w.address, w]));
    const evidence = new Map(data.evidence.map(e => [e.alias, e]));
    const gapIds = new Set(data.gaps.map(g => g.id));
    const txBySignature = new Map(data.transactions.map(tx => [tx.signature, tx]));

    it("dates nothing after the cutoff", () => {
      const late = isoStrings(data).filter(([, value]) => value > data.cutoff);
      expect(late).toEqual([]);
    });

    it("orders slots like time", () => {
      const sorted = [...data.transactions].sort((a, b) => a.at.localeCompare(b.at));
      const slots = sorted.map(tx => tx.slot);
      expect(slots).toEqual([...slots].sort((a, b) => a - b));
    });

    it("declares every wallet it moves value through, once", () => {
      expect(wallets.size).toBe(data.wallets.length);
      const used = data.transactions.flatMap(tx => [tx.fee_payer, ...tx.moves.flatMap(m => [m.from, m.to])]);
      const linked = data.links.flatMap(l => [l.from, l.to]);
      const held = data.holdings.map(h => h.owner);
      expect([...used, ...linked, ...held].filter(a => !wallets.has(a))).toEqual([]);
      expect(new Set(data.transactions.map(tx => tx.signature)).size).toBe(data.transactions.length);
    });

    it("no wallet spends what it did not receive", () => {
      expect(replay(data).overdrafts).toEqual([]);
    });

    it("holdings match the replayed transfers and the supply", () => {
      const { balance, external } = replay(data);
      const supply = BigInt(data.token.supply_raw);
      for (const holding of data.holdings) {
        if (!external.has(holding.owner)) expect(balance(holding.owner, data.token.mint)).toBe(BigInt(holding.raw));
        expect(Number((BigInt(holding.raw) * 10_000n) / supply) / 100).toBe(holding.pct);
      }
      const tracked = data.wallets.filter(w => !w.external && balance(w.address, data.token.mint) > 0n).map(w => w.address);
      expect(tracked.filter(a => !data.holdings.some(h => h.owner === a))).toEqual([]);
      const top10 = data.holdings.filter(h => !h.known).map(h => h.pct).sort((a, b) => b - a).slice(0, 10);
      expect(top10.reduce((sum, pct) => sum + pct, 0)).toBeCloseTo(data.top10_pct_excluding_known, 6);
      expect(data.holdings.reduce((sum, h) => sum + h.pct, 0)).toBeLessThanOrEqual(100);
    });

    it("evidence has a unique alias and hash, and tx evidence points to its transactions", () => {
      expect(new Set(data.evidence.map(e => e.alias)).size).toBe(data.evidence.length);
      expect(new Set(data.evidence.map(e => e.key)).size).toBe(data.evidence.length);
      for (const e of data.evidence) {
        if (e.kind === "social") expect(e.alias.startsWith("S-")).toBe(true);
        else expect(e.alias.startsWith("E-")).toBe(true);
        if (e.kind !== "tx") continue;
        const ats = e.signatures.map(s => txBySignature.get(s)?.at);
        expect(ats.every(at => at !== undefined)).toBe(true);
        expect(e.at).toBe([...ats].sort()[0]);
      }
    });

    it("golden rule: every link and finding has evidence or a gap, and every reference resolves", () => {
      for (const item of [...data.links, ...data.findings]) {
        expect(item.evidence.length + (item.gaps?.length ?? 0), item.id).toBeGreaterThan(0);
        expect(item.evidence.filter(a => !evidence.has(a)), item.id).toEqual([]);
        expect((item.gaps ?? []).filter(g => !gapIds.has(g)), item.id).toEqual([]);
      }
      for (const gap of data.gaps) expect((gap.evidence ?? []).filter(a => !evidence.has(a)), gap.id).toEqual([]);
      for (const check of data.checks) {
        expect((check.evidence ?? []).filter(a => !evidence.has(a)), check.check).toEqual([]);
        if (check.state === "unverified") expect(check.gap !== undefined && gapIds.has(check.gap), check.check).toBe(true);
      }
    });

    it("R1: a link above weak has a transaction that moves value between its two wallets", () => {
      for (const link of data.links.filter(l => l.level !== "weak")) {
        const direct = link.evidence
          .map(a => evidence.get(a))
          .flatMap(e => (e?.kind === "tx" ? e.signatures : []))
          .flatMap(s => txBySignature.get(s)?.moves ?? [])
          .some(m => (m.from === link.from && m.to === link.to) || (m.from === link.to && m.to === link.from));
        expect(direct, link.id).toBe(true);
      }
    });

    it("R2: a funding link says it does not prove a common owner", () => {
      for (const link of data.links.filter(l => l.type === "funding")) {
        expect(link.caveat, link.id).toMatch(/does not show that one person controls both/);
      }
    });

    it("R3: service and timing links are weak and no group uses a weak link", () => {
      for (const link of data.links.filter(l => l.type === "shared_service" || l.type === "timing")) expect(link.level, link.id).toBe("weak");
      const weak = new Set(data.links.filter(l => l.level === "weak").map(l => l.id));
      expect(data.groups.flatMap(g => g.links).filter(id => weak.has(id))).toEqual([]);
    });

    it("R4: a partial module has its gaps", () => {
      for (const [module, status] of Object.entries(data.modules)) {
        if (status === "partial") expect(data.gaps.some(g => g.module === module), module).toBe(true);
      }
    });

    it("R6: no generated text presents scam, rug or insider", () => {
      const texts = [...data.links.flatMap(l => [l.reason, l.caveat]), ...data.findings.map(f => f.text), ...data.gaps.map(g => g.text),
        ...data.evidence.map(e => e.summary)];
      expect(texts.filter(t => FORBIDDEN.test(t))).toEqual([]);
    });

    it("R7: every label carries its source", () => {
      for (const label of data.wallets.flatMap(w => w.labels)) expect(label.label_source.length).toBeGreaterThan(0);
    });

    it("an indication names its alternative and a hypothesis what would confirm it", () => {
      for (const f of data.findings) {
        if (f.level === "indication") expect(f.alternatives?.length, f.id).toBeGreaterThan(0);
        if (f.level === "hypothesis") expect(f.confirm_with, f.id).toBeDefined();
      }
    });
  });

  it("case B: few signals, no group and nothing above weak between holders", () => {
    const data = byCase("B");
    expect(data.groups).toEqual([]);
    expect(data.links.every(l => l.level === "weak")).toBe(true);
    expect(data.top10_pct_excluding_known).toBeLessThan(10);
    expect([data.token.mint_authority, data.token.freeze_authority, data.token.metadata_mutable]).toEqual([null, null, false]);
    expect(data.other_launches).toHaveLength(1);
    expect(data.other_launches[0]?.dev_holds_raw).toBe(data.other_launches[0]?.dev_bought_raw);
    expect(data.findings.some(f => f.level === "indication" || f.level === "hypothesis")).toBe(false);
    expect(Object.values(data.modules).every(s => s === "ready")).toBe(true);
  });

  it("case C: the trace stops at a wallet with no SOL transfer in, and nothing is claimed past it", () => {
    const data = byCase("C");
    const x = data.wallets.find(w => w.note?.startsWith("wallet X"));
    expect(x).toBeDefined();
    const solTransfersIn = data.transactions.filter(tx => tx.kind === "transfer" && tx.moves.some(m => m.to === x?.address && m.asset === "SOL"));
    expect(solTransfersIn).toEqual([]);
    expect(data.gaps.some(g => g.kind === "trace_end")).toBe(true);
    expect(data.findings.filter(f => f.level === "fact").map(f => f.text).join(" ")).not.toMatch(/wallet Z (funded|controls|is behind)/i);
  });

  it("case C: an unreachable post is not called deleted, and the failed sources and check stay visible", () => {
    const data = byCase("C");
    expect(data.social?.posts.map(p => p.state)).toEqual(["inaccessible"]);
    const texts = [...data.findings.map(f => f.text), ...data.links.map(l => l.reason)];
    expect(texts.filter(t => /\bdeleted\b/i.test(t))).toEqual([]);
    expect(data.gaps.map(g => g.kind)).toEqual(expect.arrayContaining(["source_unavailable", "check_failed", "unconfirmed_deletion"]));
    expect(data.checks.find(c => c.check === "metadata_mutable")?.state).toBe("unverified");
    expect(data.modules.social).toBe("partial");
    expect(data.modules.security).toBe("partial");
  });

  it("case C: exchange funding stays weak, and conflicting labels and counts are both kept", () => {
    const data = byCase("C");
    const service = data.wallets.filter(w => w.roles.includes("service"));
    expect(service.flatMap(w => w.labels.map(l => l.label_source)).sort()).toEqual(["helius-wallet-identity", "insightx-labels"]);
    const serviceLinks = data.links.filter(l => l.type === "shared_service");
    expect(serviceLinks.length).toBeGreaterThan(0);
    expect(serviceLinks.every(l => l.level === "weak")).toBe(true);
    expect(data.groups).toEqual([]);
    expect(data.market.filter(m => m.field === "holder_count").map(m => m.source).sort()).toEqual(["helius-das", "market-aggregator"]);
  });
});

describe("backlog.md: every evidence rule has its test", () => {
  const backlog = () => readDoc("backlog.md");
  const rules = ["R0", "R1", "R2", "R3", "R4", "R5", "R6", "R7"];

  it.each(rules)("%s has a row with a story and a named test file", rule => {
    const row = backlog().split("\n").find(line => line.startsWith(`| **${rule}**`));
    expect(row, `no row for ${rule} in the rules table`).toBeDefined();
    expect(row).toMatch(/\| [0-9]-\d{2} /);
    expect(row).toMatch(/`src\/[\w/.-]+\.test\.ts › [^`]+`/);
  });

  it("every story has a verifiable criterion and a test", () => {
    const stories = backlog().split("\n").filter(line => /^\| [3-9]-\d{2} \|/.test(line));
    expect(stories.length).toBeGreaterThanOrEqual(30);
    for (const story of stories) {
      const cells = story.split("|").map(c => c.trim());
      expect(cells[3]?.length, story).toBeGreaterThan(20);
      expect(cells[4], story).toMatch(/`src\/[\w/.-]+\.test\.ts › [^`]+`/);
    }
  });
});
