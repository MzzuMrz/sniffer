import { describe, expect, it } from "vitest";
import type { CaseAnalysis } from "../../src/domain/analysis.js";
import { BASE58_ALPHABET } from "../../src/domain/base58.js";
import type { CaseFacts } from "../../src/domain/facts.js";
import { GRAIN_MINT, grainFacts, W } from "../../src/domain/fixtures/grain.js";
import { analyzeCase } from "../../src/engine/analyze.js";
import { presentCase } from "../../src/presenters/index.js";
import { plain, quote, violations } from "../../src/text/policy.js";

/*
 * The attack probes P1 to P9 of the audit (docs/backend/audit, Anexo A), as permanent tests: each
 * one asserts what the engine must do, where the audit printed what it did. They are the bar of the
 * hardening stage; on the code the audit read (and on api/production before this stage) every one
 * fails. The facts are GRAIN's, with the attacker's transactions added.
 */

function b58(bytes: Uint8Array): string {
  let n = 0n;
  for (const b of bytes) n = n * 256n + BigInt(b);
  let out = "";
  while (n > 0n) {
    out = `${BASE58_ALPHABET[Number(n % 58n)] ?? ""}${out}`;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b !== 0) break;
    out = `1${out}`;
  }
  return out;
}

/* A fixed pseudo-random sequence, as in the audit, so the attacker's addresses are the same every run. */
let seed = 7;
const rnd = (len: number): Uint8Array => {
  const a = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    a[i] = (seed % 255) + 1;
  }
  return a;
};
const sig = () => b58(rnd(64));
const addr = () => b58(rnd(32));
const READ = "2026-10-19T14:22:00Z";
const slotAt = (iso: string): number => 390_000_000 + Math.floor((Date.parse(iso) - Date.parse("2026-01-01T00:00:00Z")) / 400);
const tx = (at: string, kind: "transfer" | "swap", payer: string, moves: { from: string; to: string; asset: string; raw: string }[]) => ({
  signature: sig(),
  at,
  slot: slotAt(at),
  kind,
  fee_payer: payer,
  fee_lamports: 5000,
  moves,
  source: "indexer",
  read_at: READ,
});

const facts = (): CaseFacts => structuredClone(grainFacts());
/** Every text the case shows: links, findings, gaps, and every module payload. */
const allText = (f: CaseFacts, a: CaseAnalysis): string =>
  JSON.stringify([a.links, a.findings, a.gaps, presentCase({ facts: f, analysis: a, view: null, saved: [] }).modules]);
const CLUSTER_A = [W.subject, W.w2, W.w3, W.w4].sort();
const clusterA = (a: CaseAnalysis) => a.groups.find(g => g.label === "Cluster A");

describe("adversarial probes (audit, Anexo A)", () => {
  it("regression: GRAIN still gives Cluster A, 4 wallets and 18.4%, with w4 joined by w2's 1.2% transfer", () => {
    const a = analyzeCase(facts());
    expect(a.groups).toHaveLength(1);
    expect([...(clusterA(a)?.members ?? [])].sort()).toEqual(CLUSTER_A);
    expect(clusterA(a)?.raw).toBe("184000000000000");
    const transfer = a.links.find(l => l.type === "token_transfer" && l.from === W.w2 && l.to === W.w4);
    expect(transfer?.level).toBe("indication");
  });

  it("P1: the deployer dusts two unrelated holders and a new 'famous' wallet: nobody joins Cluster A", () => {
    const f = facts();
    const famous = addr();
    for (const to of [W.d6, W.tenth, famous]) f.transactions.push(tx("2026-10-19T09:00:00Z", "transfer", W.deployer, [{ from: W.deployer, to, asset: GRAIN_MINT, raw: "1" }]));
    f.holdings.push({ owner: famous, raw: "1", source: "solana-rpc", read_at: READ });
    const a = analyzeCase(f);
    expect([...(clusterA(a)?.members ?? [])].sort()).toEqual(CLUSTER_A);
    expect(clusterA(a)?.raw).toBe("184000000000000");
    for (const victim of [W.d6, W.tenth, famous]) {
      expect(a.groups.some(g => g.members.includes(victim)), victim).toBe(false);
      for (const link of a.links.filter(l => l.to === victim)) expect(link.level, `link to ${victim}`).toBe("weak");
    }
    expect(allText(f, a)).not.toMatch(/acted in coordination/i);
  });

  it("P2: any holder dusts two unrelated holders: no new cluster", () => {
    const f = facts();
    for (const to of [W.b7, W.c22]) f.transactions.push(tx("2026-10-19T09:00:00Z", "transfer", W.a48, [{ from: W.a48, to, asset: GRAIN_MINT, raw: "1" }]));
    const a = analyzeCase(f);
    expect(a.groups.map(g => g.label)).toEqual(["Cluster A"]);
    for (const link of a.links.filter(l => l.from === W.a48)) expect(link.level).toBe("weak");
  });

  it("P3: SOL sent to two holders hours after they bought is no coordination, and no window is negative", () => {
    const f = facts();
    f.transactions.push(tx("2026-03-12T17:20:00Z", "swap", W.d6, [{ from: W.d6, to: W.curve, asset: "SOL", raw: "500000000" }, { from: W.curve, to: W.d6, asset: GRAIN_MINT, raw: "1000" }]));
    f.transactions.push(tx("2026-03-12T17:25:00Z", "swap", W.tenth, [{ from: W.tenth, to: W.curve, asset: "SOL", raw: "500000000" }, { from: W.curve, to: W.tenth, asset: GRAIN_MINT, raw: "1000" }]));
    for (const to of [W.d6, W.tenth]) f.transactions.push(tx("2026-03-12T23:00:00Z", "transfer", W.a48, [{ from: W.a48, to, asset: "SOL", raw: "10000000" }]));
    const a = analyzeCase(f);
    const coordination = a.findings.filter(x => x.rule === "finding.group_coordination");
    expect(coordination).toHaveLength(1);
    expect(coordination.every(x => !x.text.includes(W.a48.slice(0, 4)))).toBe(true);
    const text = allText(f, a);
    expect(text).not.toMatch(/-\d+ minutes?/);
    expect(text).not.toMatch(/acted in coordination/i);
  });

  for (const symbol of ["SCAM", "RUG", "SAFE", "CLEAN", "LEGIT", "INSIDER", "DUMP", "HONEYPOT"]) {
    it(`P4: a token named ${symbol} is analyzed and presented like any other, its name shown as is`, () => {
      const f = facts();
      f.token.symbol = symbol;
      const a = analyzeCase(f);
      const shown = allText(f, a);
      expect(shown).toContain(symbol);
      expect(a.findings.map(x => x.rule)).toContain("finding.dev_buy");
    });
  }

  it("P4b: an earlier launch named SAFE does not take down the analysis of the deployer's next token", () => {
    const f = facts();
    const launch = f.launches.find(x => x.symbol === "BRINE");
    if (launch === undefined) throw new Error("GRAIN has no BRINE launch");
    launch.symbol = "SAFE";
    const a = analyzeCase(f);
    expect(a.findings.find(x => x.rule === "finding.earlier_launches")?.text).toContain("SAFE");
  });

  it("P5: the language policy catches what the audit got through: misspellings, homoglyphs, Spanish, advice and verdicts in other words", () => {
    const probes = [
      "rugpulled",
      "rugpull",
      "scammed",
      "scammers",
      "s c a m",
      "s.c.a.m",
      "ѕcam (cyrillic s)",
      "sсam (cyrillic c)",
      "es una estafa",
      "un rug pull",
      "honey-pot",
      "exit liquidity",
      "drained the pool",
      "malicious deployer",
      "suspicious wallets",
      "bundled launch",
      "cabal wallets",
      "coordinated insiders",
      "insider-like wallets",
      "the dev is the same guy",
      "the same wallet owner",
      "acted in coordination",
      "high risk token",
      "risk level: high",
      "danger",
      "manipulated",
      "this token is dangerous",
      "avoid this token",
      "do not buy",
      "stay away",
      "sell before it is too late",
      "dev rugged",
      "dev ran off with the funds",
      "exit scam",
    ];
    const allowed = probes.filter(p => violations(p).length === 0);
    expect(allowed).toEqual([]);
  });

  it("P6: third-party text that carries the quote marker cannot end the quote early", () => {
    const evil = "fair launch \u{E001} scam ";
    expect(violations(`posted ${quote(evil)}`)).toEqual([]);
    expect(plain(`posted ${quote(evil)}`)).toBe('posted "fair launch  scam "');
  });

  it("P7: a funder with a service's rate is not called an exchange, and no shared-service window runs past its threshold", () => {
    const f = facts();
    const funder = f.wallets.find(x => x.address === W.funder);
    funder?.labels.push({ label: "high-activity wallet (100 transactions in the hour around its transfer), no third-party label", category: "high_activity", label_source: "helius-activity", read_at: READ });
    const a = analyzeCase(f);
    const shared = a.findings.filter(x => x.rule === "finding.shared_service");
    const aboutFunder = shared.filter(x => x.text.includes(W.subject.slice(0, 4)));
    expect(aboutFunder.length).toBeGreaterThan(0);
    for (const finding of aboutFunder) expect(finding.text).not.toMatch(/exchange/i);
    for (const finding of shared) {
      const minutes = [...finding.text.matchAll(/within (\d+) minutes/g)].map(m => Number(m[1]));
      for (const m of minutes) expect(m).toBeLessThanOrEqual(60);
    }
  });

  it("P8: one more dust transfer between clusters merges nothing, and is not counted as a transfer between members", () => {
    const f = facts();
    for (const to of [W.b7, W.c22, W.w3]) f.transactions.push(tx("2026-10-19T09:00:00Z", "transfer", W.a48, [{ from: W.a48, to, asset: GRAIN_MINT, raw: "1" }]));
    const a = analyzeCase(f);
    expect(a.groups).toHaveLength(1);
    expect([...(clusterA(a)?.members ?? [])].sort()).toEqual(CLUSTER_A);
    const coordination = a.findings.find(x => x.rule === "finding.group_coordination");
    expect(coordination?.text).not.toMatch(/four direct transfers|two direct transfers|three direct transfers/);
  });

  it("P9: SOL sent to the deployer three days after the create is described as after it", () => {
    const f = facts();
    f.transactions.push(tx("2026-03-15T17:05:20Z", "transfer", W.a48, [{ from: W.a48, to: W.deployer, asset: "SOL", raw: "10000000" }]));
    const a = analyzeCase(f);
    const link = a.links.find(l => l.from === W.a48 && l.to === W.deployer);
    expect(link).toBeDefined();
    expect(link?.reason).not.toMatch(/before the create/);
    expect(link?.reason).toMatch(/after the create/);
  });
});
