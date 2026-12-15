import { describe, expect, it } from "vitest";
import { fullTransactionSchema } from "../providers/helius.js";
import fixture from "./fixtures/fud-case.json" with { type: "json" };
import { toTransactionFact } from "./transactions.js";
import { readLaunchWindow } from "./launch-window.js";
import { z } from "zod";
import { getAddressDecoder } from "@solana/kit";
import { decodeStreamflow, STREAMFLOW } from "./custody.js";
import { citeTx } from "../engine/rules/cite.js";
import { makeFinding } from "../engine/invariants.js";

const transactions = fixture.transactions.map(t => fullTransactionSchema.parse(t));
const parsed = transactions.flatMap(tx => {
  const fact = toTransactionFact(tx, { mint: fixture.mint, source: "helius-rpc", readAt: fixture.readAt, isKnownAccount: a => a === fixture.curve || a === fixture.pool });
  return fact === null ? [] : [fact];
});
const signature = (alias: string) => fixture.aliases.find(a => a.alias === alias)?.signatures[0];
const tx = (alias: string) => parsed.find(t => t.signature === signature(alias));

describe("FUD recorded transaction regression", () => {
  it("reads all eight buyers, the market quote and the observed graduation in chain order", () => {
    expect(tx("E-04")?.trades?.map(t => t.quote_raw)).toEqual(["6089210049", "7216841539", "7512415258", "9200976062"]);
    expect(tx("E-03")?.trades?.map(t => t.quote_raw)).toEqual(["3648472189", "2723039337", "2889736317", "3871989739"]);
    const create = tx("E-01");
    expect(create?.initial_supply_raw).toBe("1000000000000000");
    const window = readLaunchWindow(transactions, { mint: fixture.mint, creator: fixture.creator, bondingCurve: fixture.curve, createSignature: signature("E-01") ?? "", pageLimit: 100, readAt: fixture.readAt });
    expect(window?.findings.same_slot_buyers).toHaveLength(8);
    expect(tx("E-02")?.kind).toBe("migrate");
    expect(tx("E-02")?.transaction_index).toBeGreaterThan(tx("E-03")?.transaction_index ?? Infinity);
    const total = [create, tx("E-03"), tx("E-04")].flatMap(t => t?.trades ?? []).reduce((sum, t) => sum + BigInt(t.token_raw), 0n);
    expect(total).toBe(793100000000000n);
  });
  it("retains both E-16 flows with distinct execution positions", () => {
    const movements = tx("E-16")?.moves.filter(m => m.asset === "SOL") ?? [];
    expect(movements.map(m => m.raw).sort()).toEqual(["14787198341", "4929066113"]);
    expect(movements.find(m => m.to === fixture.creator)?.raw).toBe("14787198341");
    expect(new Set(movements.map(m => m.instruction)).size).toBe(2);
  });
  it("keeps five Streamflow allocations as transfers, with separate recipients", () => {
    const allocations = ["E-10", "E-11", "E-12", "E-13", "E-14"].flatMap(a => tx(a)?.moves.filter(m => m.asset === fixture.mint) ?? []);
    expect(new Set(allocations.map(m => m.to)).size).toBe(5);
    expect(allocations.every(m => m.operation === "transfer")).toBe(true);
    expect(allocations.reduce((sum, m) => sum + BigInt(m.raw), 0n)).toBe(624999999999999n);
  });
});

import { fudFacts } from "../testing/fud.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentCase } from "../presenters/index.js";
import { Context } from "../engine/context.js";
import { creatorActivity, creatorSolLedger } from "../engine/creator-activity.js";

describe("FUD report consistency", () => {
  const facts = fudFacts();
  const analysis = analyzeCase(facts);
  const report = presentCase({ facts, analysis, view: null, saved: [] });
  it("rejects a claimed return whose cited movements only go out of the creator", () => {
    const ctx = new Context(facts);
    const outgoing = facts.transactions.filter(t => [signature("E-24"), signature("E-25")].includes(t.signature));
    const move = outgoing.flatMap(t => t.moves).find(m => m.asset === facts.token.mint);
    if (move === undefined) throw new Error("E-24 missing");
    expect(() => makeFinding(ctx, { rule: "finding.two_way_flow", module: "summary", level: "fact", text: "Claimed return", in_summary: true, alternatives: [], gaps: [],
      claim: { kind: "funding_return", from: move.from, to: move.to, asset: move.asset, raw: move.raw }, keys: outgoing.map(t => citeTx(ctx, t)),
    })).toThrow("Cited movements do not support");
  });
  it("opens a curve sanity gap when a quote is replaced by a small fee", () => {
    const corrupted = structuredClone(facts);
    const trade = corrupted.transactions.find(t => t.signature === signature("E-03"))?.trades?.[0];
    if (trade === undefined) throw new Error("E-03 trade missing");
    trade.quote_raw = "10000000";
    expect(analyzeCase(corrupted).gaps.some(g => g.rule === "check.curve_sanity")).toBe(true);
  });
  it("does not treat E-24/E-25 as a funding return or shared upstream evidence", () => {
    expect(analysis.findings.filter(f => ["finding.two_way_flow", "finding.common_source"].includes(f.rule))).toEqual([]);
    const link = analysis.links.find(l => l.evidence.includes("E-24") && l.evidence.includes("E-25"));
    expect(link?.caveat).toContain("same direction");
    expect(analysis.findings.find(f => f.rule === "finding.service_return")?.evidence).toEqual(expect.arrayContaining(["E-06", "E-26", "E-27"]));
  });
  it("retains custody concentration and all five transfers without inferring a common controller", () => {
    expect(facts.wallets.filter(w => w.custody).map(w => w.custody?.category)).toEqual(Array(5).fill("vesting"));
    expect(facts.wallets.filter(w => w.custody).every(w => w.custody?.cancelable_by_sender === false && w.custody.transferable_by_sender === true && w.custody.withdrawable_raw === "0")).toBe(true);
    const concentration = analysis.checks.find(c => c.check === "holder_concentration");
    expect(concentration?.observed["denominator"]).toBe("total_supply");
    expect(concentration?.observed["unclassified_programs_included"]).toEqual([]);
    expect(concentration?.observed["top10_pct_total_supply"]).toBeGreaterThan(63);
    for (const w of facts.wallets.filter(w => w.custody)) {
      expect(analysis.links.some(l => l.from === facts.token.creator && l.to === w.address && l.type === "token_transfer")).toBe(true);
      expect(analysis.groups.some(g => g.members.includes(w.address))).toBe(false);
    }
  });
  it("does not label an empty funding-only address as a former token holder", () => {
    const holders = JSON.stringify(report.modules.holders);
    expect(holders).toContain('"k":"Former holders","v":"3hya');
    expect(holders).toContain('"k":"Other linked addresses","v":"gasZ');
    expect(holders).not.toContain('"k":"Former holders","v":"gasZ');
  });
  it("uses current supply for concentration and initial supply for the create", () => {
    expect(analysis.findings.find(f => f.rule === "finding.dev_buy")?.text).toContain("62.5%");
    expect(analysis.gaps.filter(g => g.rule === "check.curve_sanity")).toEqual([]);
    const liquidity = analysis.checks.find(c => c.check === "liquidity");
    expect(liquidity?.observed["price_impact_pct"]).toBe(8);
    expect(liquidity?.observed["final_spot_price_drop_pct"]).toBe(16);
  });
  it("keeps the funding timeline denominator and service labels consistent with the evidence", () => {
    const funding = JSON.stringify(report.modules.funding);
    expect(funding).toContain("62.5% of initial supply");
    expect(funding).not.toContain("dev buy, 63.2%");
    expect(funding).toContain("high activity; service unverified");
    expect(funding).not.toContain('"fromNote":"known service"');
  });
  it("uses each asset's units and retains nonzero native dust in evidence", () => {
    const extra = structuredClone(facts);
    const base = extra.transactions.find(t => t.signature === signature("E-16"));
    if (!base) throw new Error("E-16 missing");
    base.moves.push({ from: fixture.creator, to: fixture.pool, asset: "So11111111111111111111111111111111111111112", raw: "1000000000", instruction: "99" });
    base.moves.push({ from: fixture.creator, to: fixture.pool, asset: "unknown-mint", raw: "1000000", instruction: "100" });
    base.moves.push({ from: fixture.creator, to: fixture.pool, asset: "SOL", raw: "90372", instruction: "101" });
    const rendered = presentCase({ facts: extra, analysis: analyzeCase(extra), view: null, saved: [] }).evidence["E-16"]?.text;
    expect(rendered).toContain("1 WSOL");
    expect(rendered).not.toContain("1,000 WSOL");
    expect(rendered).toContain("1000000 base units");
    expect(rendered).toContain("0.000090372 SOL");
  });
  it("reconciles both launch-day fee collections and explicitly leaves history gaps open", () => {
    const ledger = creatorSolLedger(new Context(facts));
    const claims = ledger.rows.filter(r => r.protocol_actions.includes("creator_fee_collection") && r.at.slice(0, 10) === "2026-09-23");
    expect(claims.map(r => r.change)).toEqual(["13688909094", "3921382371"]);
    expect(claims.every(r => r.unexplained === "0")).toBe(true);
    expect(ledger.complete).toBe(false);
    expect(analysis.gaps.some(g => g.rule === "finding.accounting" && g.module === "funding")).toBe(true);
    expect(creatorActivity(new Context(facts)).unresolved_recipients.length).toBeGreaterThan(0);
  });
  it("shows all movements for E-16 and never maps the total allocation to its first recipient", () => {
    expect(report.evidence["E-01"]?.text).toContain("62.5% of initial");
    const detail = report.evidence["E-16"];
    expect(detail?.movements?.filter(m => m.asset === "SOL").map(m => m.raw).sort()).toEqual(["14787198341", "4929066113"]);
    expect(detail?.text).toContain("14.787198341 SOL");
    expect(detail?.text).toContain("4.929066113 SOL");
    const text = JSON.stringify(report);
    expect(text).not.toContain("sent 63.2% to BMwE");
    expect(text).not.toContain("sent 63.2% to funder");
    expect(text).not.toContain("no private key");
  });
});

describe("Streamflow custody guards", () => {
  const account = z.object({ lamports: z.number(), owner: z.string(), data: z.tuple([z.string(), z.string()]), executable: z.boolean() });
  const rows = fixture.custody_accounts.flatMap(r => {
    const values = z.object({ value: z.array(account) }).parse(r.body).value;
    const addresses = z.object({ params: z.tuple([z.array(z.string()), z.unknown()]) }).parse(r.query).params[0];
    return values.map((value, i) => ({ value, address: addresses[i] ?? "", at: r.readAt }));
  });
  const contract = rows.find(r => r.value.owner === STREAMFLOW);
  if (contract === undefined) throw new Error("No recorded Streamflow contract");
  const escrow = getAddressDecoder().decode(Buffer.from(contract.value.data[0], "base64").subarray(209, 241));
  const vault = rows.find(r => r.address === escrow);
  if (vault === undefined) throw new Error("No recorded escrow");
  it("rejects the wrong owner, mint and unsupported layout", () => {
    expect(decodeStreamflow(contract.address, { ...contract.value, owner: fixture.creator }, vault.value, fixture.mint, vault.at)).toBeNull();
    expect(decodeStreamflow(contract.address, contract.value, vault.value, fixture.creator, vault.at)).toBeNull();
    const bytes = Buffer.from(contract.value.data[0], "base64"); bytes[8] = 99;
    expect(decodeStreamflow(contract.address, { ...contract.value, data: [bytes.toString("base64"), "base64"] }, vault.value, fixture.mint, vault.at)).toBeNull();
  });
  it("does not claim a locked amount from a paused schedule", () => {
    const bytes = Buffer.from(contract.value.data[0], "base64"); bytes.writeBigUInt64LE(123n, 672);
    const decoded = decodeStreamflow(contract.address, { ...contract.value, data: [bytes.toString("base64"), "base64"] }, vault.value, fixture.mint, vault.at);
    expect(decoded?.locked_raw).toBeUndefined();
    expect(decoded?.withdrawable_raw).toBeUndefined();
    expect(decoded?.detail).toContain("unverified");
  });
  it("withholds scheduled amounts when escrow does not reconcile and rejects a changed authority", () => {
    const bytes = Buffer.from(vault.value.data[0], "base64");
    bytes.writeBigUInt64LE(0n, 64);
    const changed = { ...vault.value, data: [bytes.toString("base64"), "base64"] };
    const decoded = decodeStreamflow(contract.address, contract.value, changed, fixture.mint, vault.at);
    expect(decoded?.locked_raw).toBeUndefined();
    expect(decoded?.withdrawable_raw).toBeUndefined();
    expect(decoded?.detail).toContain("unreconciled");
    bytes.fill(0, 32, 64);
    expect(decodeStreamflow(contract.address, contract.value, { ...vault.value, data: [bytes.toString("base64"), "base64"] }, fixture.mint, vault.at)).toBeNull();
  });
});
