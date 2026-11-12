import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseOrFail } from "../testing/expect-schema.js";

/*
 * Checks the backend docs that carry data or obligations:
 *  - docs/backend/cases.md: the domain data of test cases B and C must add up (no wallet spends
 *    what it did not receive, holdings match the transfers, nothing dated after the cutoff) and must
 *    respect the evidence rules the engine will enforce.
 *  - docs/backend/backlog.md: every evidence rule has a story and a named test.
 */

const DOCS = new URL("../../../docs/backend/", import.meta.url);
const readDoc = (name: string) => readFileSync(new URL(name, DOCS), "utf8");

/* ---------------------------------------------------------------- base58 */

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Byte length of a base58 string, or null when it is not base58. */
function base58ByteLength(text: string): number | null {
  let value = 0n;
  for (const char of text) {
    const digit = ALPHABET.indexOf(char);
    if (digit < 0) return null;
    value = value * 58n + BigInt(digit);
  }
  let length = 0;
  for (; value > 0n; value >>= 8n) length++;
  for (const char of text) {
    if (char !== "1") break;
    length++;
  }
  return length;
}

const addressSchema = z.string().refine(s => s.length >= 32 && s.length <= 44 && base58ByteLength(s) === 32, "expected a full address");
const signatureSchema = z.string().refine(s => s.length >= 86 && s.length <= 88 && base58ByteLength(s) === 64, "expected a full signature");
const isoSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/);
const rawSchema = z.string().regex(/^\d+$/);
const aliasSchema = z.string().regex(/^[ES]-\d{2,}$/);
const levelSchema = z.enum(["fact", "indication", "hypothesis", "weak"]);
const moduleSchema = z.enum(["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"]);

/* ------------------------------------------------- case data, as cases.md writes it */

const moveSchema = z.strictObject({ from: addressSchema, to: addressSchema, asset: z.union([z.literal("SOL"), addressSchema]), raw: rawSchema });
const transactionSchema = z.strictObject({
  signature: signatureSchema,
  at: isoSchema,
  slot: z.number().int().positive(),
  kind: z.enum(["transfer", "swap", "create", "migrate"]),
  fee_payer: addressSchema,
  fee_lamports: z.number().int().nonnegative(),
  moves: z.array(moveSchema).min(1),
});
const evidenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    alias: aliasSchema, key: z.string().regex(/^sha256:[0-9a-f]{64}$/), kind: z.literal("tx"), at: isoSchema, at_end: isoSchema.optional(),
    summary: z.string().min(1), signatures: z.array(signatureSchema).min(1), source: z.string().min(1), read_at: isoSchema,
  }),
  z.strictObject({
    alias: aliasSchema, key: z.string().regex(/^sha256:[0-9a-f]{64}$/), kind: z.literal("account"), at: isoSchema,
    summary: z.string().min(1), account: addressSchema, slot: z.number().int().positive(), source: z.string().min(1), read_at: isoSchema,
  }),
  z.strictObject({
    alias: aliasSchema, key: z.string().regex(/^sha256:[0-9a-f]{64}$/), kind: z.literal("social"), at: isoSchema, summary: z.string().min(1),
    post_url: z.url(), capture_url: z.url(), captured_at: isoSchema, source: z.string().min(1), read_at: isoSchema,
  }),
]);
const labelSchema = z.strictObject({ label: z.string().min(1), category: z.string().min(1), label_source: z.string().min(1), read_at: isoSchema });
const walletSchema = z.strictObject({
  address: addressSchema,
  roles: z.array(z.enum(["deployer", "holder", "funder", "service", "pool", "program_owned"])).min(1),
  external: z.boolean(),
  external_reason: z.string().min(1).optional(),
  labels: z.array(labelSchema),
  note: z.string().optional(),
});
const linkSchema = z.strictObject({
  id: z.string().regex(/^L-\d{2}$/),
  from: addressSchema,
  to: addressSchema,
  type: z.enum(["funding", "token_transfer", "mixed", "shared_service", "timing"]),
  level: levelSchema,
  evidence: z.array(aliasSchema),
  gaps: z.array(z.string()).optional(),
  reason: z.string().min(1),
  caveat: z.string().min(1),
});
const findingSchema = z.strictObject({
  id: z.string().regex(/^F-\d{2}$/),
  module: moduleSchema,
  level: levelSchema,
  text: z.string().min(1),
  evidence: z.array(aliasSchema),
  gaps: z.array(z.string()).optional(),
  alternatives: z.array(z.string().min(1)).optional(),
  confirm_with: z.string().min(1).optional(),
});
const gapSchema = z.strictObject({
  id: z.string().regex(/^G-\d{2}$/),
  module: moduleSchema,
  kind: z.enum(["trace_end", "source_unavailable", "check_failed", "capture_missing", "unconfirmed_deletion", "conflicting_sources", "unverifiable", "link_unconfirmed"]),
  tag: z.enum(["open", "partial", "trace", "link", "social", "off-chain"]),
  text: z.string().min(1),
  evidence: z.array(aliasSchema).optional(),
});
const caseSchema = z.strictObject({
  case: z.enum(["B", "C"]),
  title: z.string().min(1),
  cutoff: isoSchema,
  token: z.strictObject({
    mint: addressSchema, name: z.string(), symbol: z.string(), decimals: z.number().int(), supply_raw: rawSchema, token_program: addressSchema,
    launchpad: z.literal("pump.fun"), created_at: isoSchema, creator: addressSchema, bonding_curve: addressSchema,
    migrated_at: isoSchema.nullable(), pool: addressSchema.nullable(), lp_burned: z.boolean().nullable(),
    mint_authority: addressSchema.nullable(), freeze_authority: addressSchema.nullable(), metadata_mutable: z.boolean().nullable(),
    read_at: isoSchema, source: z.string(),
  }),
  wallets: z.array(walletSchema),
  transactions: z.array(transactionSchema),
  evidence: z.array(evidenceSchema),
  holdings: z.array(z.strictObject({ owner: addressSchema, raw: rawSchema, pct: z.number(), known: z.boolean(), read_at: isoSchema })),
  top10_pct_excluding_known: z.number(),
  other_launches: z.array(z.strictObject({
    mint: addressSchema, symbol: z.string(), created_at: isoSchema, evidence: aliasSchema, dev_bought_raw: rawSchema, dev_holds_raw: rawSchema,
    market_cap_usd: z.strictObject({ value: z.string(), source: z.string(), read_at: isoSchema }),
  })),
  market: z.array(z.strictObject({ field: z.string(), value: z.string(), source: z.string().min(1), read_at: isoSchema })),
  checks: z.array(z.strictObject({
    check: z.string(), state: z.enum(["clear", "detected", "context", "unverified"]), observed: z.record(z.string(), z.unknown()),
    evidence: z.array(aliasSchema).optional(), gap: z.string().optional(), source: z.string().min(1), read_at: isoSchema,
  })),
  social: z.strictObject({
    account_id: z.string(), linked_by: z.string(), linked_evidence: z.array(aliasSchema),
    posts: z.array(z.strictObject({
      post_id: z.string(), created_at: isoSchema, state: z.enum(["online", "deleted", "inaccessible"]), evidence: z.array(aliasSchema),
      last_check: z.strictObject({ at: isoSchema, via: z.string(), result: z.string() }), delete_event: z.null(),
    })),
  }).optional(),
  links: z.array(linkSchema),
  groups: z.array(z.strictObject({ id: z.string(), wallets: z.array(addressSchema), links: z.array(z.string()) })),
  findings: z.array(findingSchema),
  gaps: z.array(gapSchema),
  modules: z.record(moduleSchema, z.enum(["ready", "partial", "failed"])),
});
type CaseData = z.infer<typeof caseSchema>;

function loadCases(): CaseData[] {
  const markdown = readDoc("cases.md");
  const blocks = [...markdown.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => m[1] ?? "");
  const parsed = blocks.map((block): unknown => JSON.parse(block));
  return parsed
    .filter(value => typeof value === "object" && value !== null && "case" in value)
    .map((value, i) => parseOrFail(caseSchema, value, `cases.md data block ${i + 1}`));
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
