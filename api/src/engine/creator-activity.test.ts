import { describe, expect, it } from "vitest";
import { fudFacts } from "../testing/fud.js";
import type { TransactionFact } from "../domain/facts.js";
import { Context } from "./context.js";
import { creatorActivity } from "./creator-activity.js";

describe("downstream token attribution", () => {
  const base = fudFacts();
  const creator = base.token.creator, pool = base.token.pool ?? "";
  const receiver = base.holdings.find(h => !base.wallets.some(w => w.address === h.owner))?.owner ?? "";
  function transfer(n: number, from: string, to: string, raw: string, pre: string, sale = false): TransactionFact {
    const at = new Date(Date.parse(base.token.created_at) + n * 1000).toISOString();
    return { slot: n, fee_payer: creator, fee_lamports: 5000, signature: `observed-${n}`, at, kind: sale ? "swap" : "transfer", source: "helius-rpc", read_at: base.cutoff,
      moves: [{ from, to, asset: base.token.mint, raw, instruction: "0", operation: sale ? "sell" : "transfer" }],
      token_balances: [{ owner: from, asset: base.token.mint, pre, post: String(BigInt(pre) - BigInt(raw)) }],
    };
  }
  function activity(transactions: TransactionFact[], complete = true) {
    return creatorActivity(new Context({ ...base, transactions, history_reads: complete ? [creator, receiver].map(wallet => ({ wallet, from: null, to: null, source: "helius-rpc", read_at: base.cutoff })) : [] }));
  }
  it("bounds mixed inventory sales and does not count the same possible inventory twice", () => {
    const result = activity([transfer(1, creator, receiver, "100", "100"), transfer(2, receiver, pool, "150", "200", true), transfer(3, receiver, pool, "50", "50", true)]);
    expect(result.receiver_sales.map(s => [s.lower_raw, s.upper_raw])).toEqual([["50", "100"], ["0", "50"]]);
    expect(result.receiver_sold_lower_raw).toBe("50");
    expect(result.receiver_sold_upper_raw).toBe("100");
  });
  it("removes proven returns before attributing a resent allocation", () => {
    const result = activity([transfer(1, creator, receiver, "100", "100"), transfer(2, receiver, creator, "100", "100"), transfer(3, creator, receiver, "100", "100"), transfer(4, receiver, pool, "100", "100", true)]);
    expect(result.receiver_sold_lower_raw).toBe("100");
    expect(result.receiver_sold_upper_raw).toBe("100");
  });
  it("leaves an incomplete receiver history unresolved and does not assert a positive lower bound", () => {
    const result = activity([transfer(1, creator, receiver, "100", "100"), transfer(2, receiver, pool, "100", "100", true)], false);
    expect(result.receiver_sold_lower_raw).toBe("0");
    expect(result.receiver_sold_upper_raw).toBe("100");
    expect(result.direct_sales_complete).toBe(false);
    expect(result.unresolved_recipients).toContain(receiver);
  });
  it("stops attribution at a labeled service", () => {
    const service = base.wallets.find(w => w.labels.some(l => l.category === "high_activity"))?.address ?? "";
    const result = activity([transfer(1, creator, service, "100", "100"), transfer(2, service, pool, "100", "100", true)]);
    expect(result.receiver_sales).toEqual([]);
    expect(result.unresolved_recipients).toContain(service);
  });
});
