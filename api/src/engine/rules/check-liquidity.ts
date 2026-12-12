import type { Context } from "../context.js";
import { makeCheck } from "../invariants.js";
import { citeTx } from "./cite.js";

export const id = "check.liquidity";

/**
 * After a migration: whether the LP was burned (the creator cannot withdraw the pool), the
 * liquidity, and what selling priceImpactSellPct of supply does to the price. The impact is the
 * average execution impact on a constant-product pool holding the pool's share of supply:
 * sold / (pool + sold). It is `context`, never a verdict.
 */
export function run(ctx: Context): void {
  const token = ctx.facts.token;
  if (token.migrated_at === null || token.pool === null) return;
  const migration = ctx.txs.find(tx => tx.signature === token.migrate_signature);
  const pool = ctx.holding(token.pool);
  const sell = (ctx.supply * BigInt(Math.round(ctx.threshold("priceImpactSellPct") * 10000))) / 1000000n;
  const constantProduct = ctx.closedWorld || token.launchpad === "pump.fun";
  const impact = pool === 0n || !constantProduct ? null : Math.round(Number((sell * 10_000n) / (pool + sell)) / 100);
  const spot = pool === 0n || !constantProduct ? null : Math.round(100 * (1 - (Number(pool) / Number(pool + sell)) ** 2));
  const liquidity = ctx.facts.market.find(m => m.field === "liquidity_usd" && (m.pool === undefined || m.pool === token.pool));
  const marketCap = ctx.facts.market.find(m => m.field === "market_cap_usd");
  makeCheck(ctx, {
    check: "liquidity",
    state: "context",
    observed: {
      lp_burned: token.lp_burned,
      liquidity_usd: liquidity?.value ?? null,
      market_cap_usd: marketCap?.value ?? null,
      sell_pct: ctx.threshold("priceImpactSellPct"),
      price_impact_pct: impact,
      average_execution_impact_pct: impact,
      final_spot_price_drop_pct: spot,
      pool_token_raw: String(pool),
      reserve_read_at: ctx.facts.holdings.find(h => h.owner === token.pool)?.read_at ?? null,
      supply_raw: String(ctx.supply),
      pool: token.pool,
      model: constantProduct ? "constant_product_without_fees" : "pool_model_unverified",
      liquidity_source: liquidity?.source ?? null,
      liquidity_read_at: liquidity?.read_at ?? null,
      market_cap_source: marketCap?.source ?? null,
      market_cap_read_at: marketCap?.read_at ?? null,
    },
    keys: migration === undefined ? [] : [citeTx(ctx, migration)],
    source: ctx.facts.holdings.find(h => h.owner === token.pool)?.source ?? "solana-rpc",
    read_at: liquidity?.read_at ?? token.read_at,
  });
  ctx.note("liquidity", id, migration === undefined ? [] : [migration.signature], ["priceImpactSellPct"]);
}
