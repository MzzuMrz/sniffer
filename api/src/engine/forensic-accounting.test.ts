import { describe, expect, it } from "vitest";
import { fudFacts } from "../testing/fud.js";
import { Context } from "./context.js";
import { creatorSolLedger } from "./creator-activity.js";
import { analyzeCase } from "./analyze.js";
import { presentCase } from "../presenters/index.js";

describe("forensic accounting limits", () => {
  it("includes unidentified high-activity holdings in concentration", () => {
    const facts = fudFacts();
    const address = facts.wallets.find(w => w.labels.some(l => l.category === "high_activity"))?.address ?? "";
    facts.holdings = [{ owner: address, raw: "100000000000000", source: "helius-rpc", read_at: facts.cutoff }];
    const analysis = analyzeCase(facts);
    expect(analysis.checks.find(c => c.check === "holder_concentration")?.observed["excluded"]).toEqual([]);
    const presented = presentCase({ facts, analysis, view: null, saved: [] });
    expect(JSON.stringify(presented.modules.holders.payload)).not.toContain("excluded from concentration figures");
  });
  it("retains a nonzero displayed balance and does not assign unread supply to other holders", () => {
    const facts = fudFacts();
    facts.holdings = [{ owner: facts.token.creator, raw: "1", source: "helius-rpc", read_at: facts.cutoff }];
    const presented = presentCase({ facts, analysis: analyzeCase(facts), view: null, saved: [] });
    expect(presented.modules.holders.payload["supply"]).toEqual(expect.arrayContaining([
      expect.objectContaining({ label: "other displayed holders", pct: expect.any(Number) }),
      expect.objectContaining({ label: "0 other observed holders", pct: 0 }),
      expect.objectContaining({ label: "supply not reconciled to observed holdings" }),
    ]));
    const rows = presented.modules.holders.payload["supply"] as { label: string; pct: number }[];
    expect(rows.find(r => r.label === "other displayed holders")?.pct).toBeGreaterThan(0);
  });
  it("does not equate an absent holder read with zero concentration", () => {
    const facts = fudFacts(); facts.holdings = [];
    const analysis = analyzeCase(facts);
    expect(analysis.checks.find(c => c.check === "holder_concentration")?.state).toBe("unverified");
    const presented = presentCase({ facts, analysis, view: null, saved: [] });
    expect(JSON.stringify(presented.modules.security.payload)).not.toContain("0.0% in the top 10");
  });
  it("does not infer revoked authorities from missing fields", () => {
    const facts = fudFacts();
    facts.account_reads = [{ account: facts.token.mint, kind: "mint", slot: 1, outcome: "ok", observed: {}, source: "helius-rpc", read_at: facts.cutoff }];
    const analysis = analyzeCase(facts);
    expect(analysis.checks.filter(c => ["mint_authority", "freeze_authority"].includes(c.check)).map(c => c.state)).toEqual(["unverified", "unverified"]);
    expect(analysis.gaps.filter(g => g.text.includes("does not prove revocation"))).toHaveLength(2);
  });
  it("does not certify a SOL ledger from histories that excluded failed fees", () => {
    const facts = fudFacts();
    facts.history_reads = [{ wallet: facts.token.creator, from: null, to: null, source: "helius-rpc", read_at: facts.cutoff }];
    expect(creatorSolLedger(new Context(facts)).complete).toBe(false);
  });
  it("withholds ledger endpoints when same-slot transaction order is unknown", () => {
    const facts = fudFacts();
    facts.transactions = facts.transactions.slice(0, 2).map((tx, i) => ({ ...tx, slot: 1, transaction_index: undefined,
      at: facts.token.created_at, native_balances: [{ account: facts.token.creator, pre: String(100 + i), post: String(101 + i) }],
    }));
    const ledger = creatorSolLedger(new Context(facts));
    expect(ledger.opening_raw).toBeNull();
    expect(ledger.closing_raw).toBeNull();
    expect(ledger.complete).toBe(false);
    expect(ledger.unresolved).toHaveLength(2);
  });
  it("compares token continuity only within the same token account", () => {
    const facts = fudFacts();
    facts.transactions = facts.transactions.slice(0, 2).map((tx, i) => ({ ...tx, slot: i + 1,
      at: new Date(Date.parse(facts.token.created_at) + (i + 1) * 1000).toISOString(),
      token_balances: [{ owner: facts.token.creator, asset: facts.token.mint, pre: String(100 + i * 200), post: String(100 + i * 200) }],
      account_token_balances: [{ owner: facts.token.creator, asset: facts.token.mint, account: i === 0 ? facts.token.creator : facts.token.mint, pre: String(100 + i * 200), post: String(100 + i * 200) }],
    }));
    const analysis = analyzeCase(facts);
    expect(analysis.gaps.some(g => g.text.includes("intervening balance change"))).toBe(false);
  });
});
