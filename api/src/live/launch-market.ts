import { z } from "zod";
import type { ModuleId } from "../contract/index.js";
import type { SourceRead, TokenFact } from "../domain/facts.js";
import { mintOfTokenId, POOLS_PER_CALL, type Candle, type CoinGeckoPool } from "../providers/coingecko.js";
import { ProviderError } from "../providers/errors.js";
import { pumpAddresses } from "./pump.js";
import { failedRead, SOURCE, type ReadContext } from "./read-context.js";

/**
 * What happened to a token's market after launch (ADR 0037), from CoinGecko: its peak market cap and
 * the day of it, its market cap now, and the last day it was still trading in earnest. One answer
 * says which of the token's pools CoinGecko knows (`pools/multi`, up to 30 per call), then one call
 * per pool gives its daily candles. The pools of a pump.fun token are derived (the bonding curve and
 * the canonical PumpSwap pool), so nothing is searched; any other token's are looked up.
 *
 * Supply comes from the chain, never from CoinGecko: a market cap is a price from CoinGecko times
 * today's supply as the mint account says it.
 */

export type MarketTarget = {
  mint: string;
  created_at: string;
  /** Today's supply, raw, and its decimals, as the mint account says. Null: not read, so no market cap. */
  supply: { raw: bigint; decimals: number } | null;
  /** The pools to read; null when they are not derived and CoinGecko is asked for them. */
  pools: string[] | null;
};

export type MarketHistory = {
  mint: string;
  /** The highest daily high times today's supply, and the day it happened. */
  peak: { value: string; at: string } | null;
  /** The price of the most liquid pool now times today's supply. */
  now: { value: string } | null;
  /** The last day whose volume was at least `activeVolumePct` of the busiest day's. Null: no trades. */
  last_active_at: string | null;
  /** Days whose volume reached that share. */
  active_days: number;
  /**
   * The shape of the first `PATH_DAYS` days (ADR 0038): each day with trades as `[days since the
   * creation day, its high in thousandths of the peak's]`. A derived figure, not the price series.
   */
  path: [number, number][];
  /** The pool with the most liquidity CoinGecko lists for it, when it lists one. */
  pool: string | null;
  /** Every pool of it CoinGecko lists (a pump.fun coin's canonical pool listed: it migrated). */
  listed: string[];
  source: string;
  /** The oldest of the answers behind it. */
  read_at: string;
};

/**
 * `unlisted`: targets CoinGecko lists no pool for. `failed`: targets whose read failed (they have no
 * history and a source read says why). Every other target has a history.
 */
export type HistoriesRead = {
  histories: Map<string, MarketHistory>;
  /** Current quotes that survived a failed candle read. */
  quotes?: Map<string, { value: string; source: string; read_at: string }>;
  sourceReads: SourceRead[];
  unlisted: Set<string>;
  failed: Set<string>;
};

/** Days of a launch's shape kept (ADR 0038): the window the survival study and the mini-charts show. */
export const PATH_DAYS = 30;
const DAY_S = 86_400;

export type HistoryOptions = {
  /** Share of the busiest day's volume a day needs to count as active (threshold launchActiveVolumePct). */
  activeVolumePct: number;
  /** Pools read per token whose pools are looked up (not derived). */
  lookedUpPools: number;
  /**
   * The survival study (ADR 0038): read hourly candles of the first `LAUNCH_HOURS_DAYS` days and count
   * days from the creation (day N is the 24 hours from N × 24 h after it), not by calendar day. Same
   * number of calls; only the first 41 days are seen, so a case keeps daily candles.
   */
  launchDays?: boolean;
};

/** Days of hourly candles the study reads after a creation: its 30-day window and one more. */
export const LAUNCH_HOURS_DAYS = 31;

/**
 * Hourly candles of several pools as days counted from the creation: day k holds the hours from
 * created + k × 24 h, with the highest high and the summed volume. Its `at` is the start of that
 * window, so "active at least N days after creation" reads the same as with calendar days.
 */
export function launchDays(createdAt: string, series: readonly Candle[][]): { at: number; high: number; volume: number }[] {
  const created = Math.floor(Date.parse(createdAt) / 1000);
  const days = new Map<number, { at: number; high: number; volume: number }>();
  for (const candles of series) {
    for (const [at, , high, , , volume] of candles) {
      if (at + 3600 <= created) continue;
      /* The candle of the creation's hour starts before it: it is day 0. */
      const k = Math.max(0, Math.floor((at - created) / DAY_S));
      if (k > LAUNCH_HOURS_DAYS) continue;
      const day = days.get(k);
      if (day === undefined) days.set(k, { at: created + k * DAY_S, high, volume });
      else days.set(k, { at: day.at, high: Math.max(day.high, high), volume: day.volume + volume });
    }
  }
  return [...days.values()].sort((a, b) => a.at - b.at);
}

const OFF = "CoinGecko is off in this deployment";
/**
 * CoinGecko refused the key (401/403: the access ended or was revoked; the hackathon key ends on
 * 2026-12-31). Retrying cannot help, so the build goes back to what it reads without CoinGecko, with
 * the same open gap as off (ADR 0037), and asks CoinGecko nothing more.
 */
const refusedKey = (error: unknown): error is ProviderError =>
  error instanceof ProviderError && error.failure === "http" && (error.status === 401 || error.status === 403);
const REFUSED = (error: ProviderError): string => `CoinGecko refused this deployment's key (HTTP ${error.status ?? "4xx"}); check the key and its plan access`;
/** CoinGecko's onchain API answers 404 for a token it does not know: no pool listed, not a failure. */
const unknownToken = (error: unknown): boolean => error instanceof ProviderError && error.failure === "http" && error.status === 404;
const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");
const dayOf = (seconds: number): string => iso(new Date(seconds * 1000));

/**
 * A USD amount as the facts keep it: a decimal as text, at most two places. From 1e21 up `toFixed`
 * writes an exponent ("1e+21"), which the facts refuse: a glitched price on a token with a huge supply
 * would fail the whole module. Such an amount is written in whole dollars instead.
 */
export function usdText(value: number): string {
  if (value >= 1e21) return BigInt(Math.round(value)).toString();
  return value.toFixed(2).replace(/\.?0+$/, "") || "0";
}

/** A market cap that can be kept: finite and not negative. Anything else is no figure, not a made-up one. */
const usdOf = (value: number): string | null => (Number.isFinite(value) && value >= 0 ? usdText(value) : null);

const number = (value: string | number | null | undefined): number | undefined => {
  const n = typeof value === "number" ? value : value === null || value === undefined || value.trim() === "" ? Number.NaN : Number(value);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
};

const wholeTokens = (supply: { raw: bigint; decimals: number }): number => Number(supply.raw) / 10 ** supply.decimals;

/** The pools of a token whose pools are known: a pump.fun coin's curve, and its canonical pool. */
export async function pumpPools(mint: string, curve?: string): Promise<string[]> {
  const derived = await pumpAddresses(mint);
  return [curve ?? derived.bondingCurve, derived.pool];
}

/** The case's own token as a target: its supply is already read, its pools derived when it is pump.fun's. */
export async function targetOfToken(token: TokenFact): Promise<MarketTarget> {
  return {
    mint: token.mint,
    created_at: token.created_at,
    supply: { raw: BigInt(token.supply_raw), decimals: token.decimals },
    pools: token.bonding_curve === null ? null : await pumpPools(token.mint, token.bonding_curve),
  };
}

const mintAccount = z.object({ data: z.object({ parsed: z.object({ type: z.literal("mint"), info: z.object({ decimals: z.number().int().min(0).max(255), supply: z.string().regex(/^\d+$/) }).loose() }) }).loose() }).loose();

/**
 * Earlier pump.fun launches as targets: their supply today, from one read of their mint accounts
 * (1 credit for up to 100). A launch whose mint cannot be read keeps no supply, and so no market cap.
 */
export async function targetsOfLaunches(
  r: ReadContext,
  module: ModuleId,
  launches: readonly { mint: string; created_at: string; curve?: string | undefined }[],
): Promise<{ targets: MarketTarget[]; sourceReads: SourceRead[] }> {
  const supplies = new Map<string, { raw: bigint; decimals: number }>();
  const sourceReads: SourceRead[] = [];
  try {
    for (let i = 0; i < launches.length; i += 100) {
      const chunk = launches.slice(i, i + 100);
      const answer = await r.helius.multipleAccounts(chunk.map(l => l.mint), "jsonParsed", r.ctx, r.signal);
      answer.data.value.forEach((account, index) => {
        const launch = chunk[index];
        const parsed = mintAccount.safeParse(account);
        if (launch === undefined || !parsed.success) return;
        const info = parsed.data.data.parsed.info;
        supplies.set(launch.mint, { raw: BigInt(info.supply), decimals: info.decimals });
      });
    }
  } catch (error) {
    sourceReads.push(failedRead(r, module, "the supply of the earlier launches", error));
  }
  const targets = await Promise.all(
    launches.map(async l => ({ mint: l.mint, created_at: l.created_at, supply: supplies.get(l.mint) ?? null, pools: await pumpPools(l.mint, l.curve) })),
  );
  return { targets, sourceReads };
}

/** Daily candles of several pools as one series, by day: the highest high, the summed volume. */
export function mergeDays(series: readonly Candle[][]): { at: number; high: number; volume: number }[] {
  const days = new Map<number, { at: number; high: number; volume: number }>();
  for (const candles of series) {
    for (const [at, , high, , , volume] of candles) {
      const day = days.get(at);
      if (day === undefined) days.set(at, { at, high, volume });
      else days.set(at, { at, high: Math.max(day.high, high), volume: day.volume + volume });
    }
  }
  return [...days.values()].sort((a, b) => a.at - b.at);
}

/**
 * The first `PATH_DAYS` days after the creation day, each day with trades as its high in thousandths of
 * the peak (whole numbers, 0 to 1,000). Days are UTC days, as CoinGecko's daily candles are.
 */
export function pathOf(createdAt: string, days: readonly { at: number; high: number }[], peak: number | undefined): [number, number][] {
  if (peak === undefined || !(peak > 0)) return [];
  const createdDay = Math.floor(Date.parse(createdAt) / 1000 / DAY_S);
  return days
    .map(d => [Math.floor(d.at / DAY_S) - createdDay, Math.round((d.high / peak) * 1000)] as [number, number])
    .filter(([day]) => day >= 0 && day <= PATH_DAYS)
    .map(([day, permille]) => [day, Math.min(1000, Math.max(0, permille))] as [number, number]);
}

/** The peak, the activity and the value now, from the merged days, the pools' prices and the supply. */
export function historyOf(
  target: MarketTarget,
  days: readonly { at: number; high: number; volume: number }[],
  pools: readonly CoinGeckoPool[],
  activeVolumePct: number,
  read: { source: string; read_at: string },
): MarketHistory {
  const supply = target.supply === null ? undefined : wholeTokens(target.supply);
  const top = days.filter(d => d.volume > 0).reduce<{ at: number; high: number } | undefined>((best, d) => (best === undefined || d.high > best.high ? d : best), undefined);
  const busiest = days.reduce((max, d) => Math.max(max, d.volume), 0);
  const active = busiest > 0 ? days.filter(d => d.volume > 0 && d.volume >= (busiest * activeVolumePct) / 100) : [];
  const deepest = [...pools].sort((a, b) => (number(b.attributes.reserve_in_usd) ?? 0) - (number(a.attributes.reserve_in_usd) ?? 0))[0];
  const price = number(deepest?.attributes.base_token_price_usd);
  const last = active.at(-1);
  const peak = top === undefined || supply === undefined ? null : usdOf(top.high * supply);
  const now = price === undefined || supply === undefined ? null : usdOf(price * supply);
  return {
    mint: target.mint,
    peak: peak === null || top === undefined ? null : { value: peak, at: dayOf(top.at) },
    now: now === null ? null : { value: now },
    last_active_at: last === undefined ? null : dayOf(last.at),
    active_days: active.length,
    path: pathOf(target.created_at, days.filter(d => d.volume > 0), top?.high),
    pool: deepest?.attributes.address ?? null,
    listed: pools.map(p => p.attributes.address),
    ...read,
  };
}

/**
 * The market history of each target. `what` names them in a gap ("the earlier launches", "PUMP").
 * Off, a target without pools, or a read that failed: no history for it, and a source read that says why.
 */
export async function readMarketHistories(
  r: ReadContext,
  module: ModuleId,
  targets: readonly MarketTarget[],
  what: string,
  options: HistoryOptions,
): Promise<HistoriesRead> {
  const histories = new Map<string, MarketHistory>();
  const quotes = new Map<string, { value: string; source: string; read_at: string }>();
  const sourceReads: SourceRead[] = [];
  const subject = `the peak market cap and last active day of ${what}`;
  const all = (): Set<string> => new Set(targets.map(t => t.mint));
  if (targets.length === 0) return { histories, sourceReads, unlisted: new Set(), failed: new Set() };
  const coingecko = r.coingecko;
  if (coingecko === undefined) {
    sourceReads.push({ module, what: subject, outcome: "not_queried", detail: OFF, source: SOURCE.coingecko, read_at: iso(r.now()) });
    return { histories, sourceReads, unlisted: new Set(), failed: all() };
  }
  /* The key refused: one open gap for the whole read, and nothing read from CoinGecko is kept. */
  const refused = (error: ProviderError): HistoriesRead => ({
    histories: new Map(),
    unlisted: new Set(),
    failed: all(),
    sourceReads: [...sourceReads.filter(read => read.source !== SOURCE.coingecko), { module, what: subject, outcome: "not_queried", detail: REFUSED(error), source: SOURCE.coingecko, read_at: iso(r.now()) }],
  });

  /* 1. Which pools exist: derived ones in batches, the others looked up token by token. */
  const poolsOf = new Map<string, CoinGeckoPool[]>();
  const readAts = new Map<string, string[]>();
  const unread = new Set<string>();
  const derived = targets.filter(t => t.pools !== null);
  const addresses = [...new Set(derived.flatMap(t => t.pools ?? []))];
  const known = new Map<string, CoinGeckoPool>();
  const poolReadAts = new Map<string, string>();
  let poolsReadAt: string | undefined;
  for (let i = 0; i < addresses.length; i += POOLS_PER_CALL) {
    try {
      const answer = await coingecko.pools(addresses.slice(i, i + POOLS_PER_CALL), r.ctx, r.signal);
      poolsReadAt = poolsReadAt ?? iso(answer.raw.fetchedAt);
      for (const address of addresses.slice(i, i + POOLS_PER_CALL)) poolReadAts.set(address, iso(answer.raw.fetchedAt));
      for (const pool of answer.data) known.set(pool.attributes.address, pool);
    } catch (error) {
      if (refusedKey(error)) return refused(error);
      sourceReads.push(failedRead(r, module, `the pools of ${what}`, error));
      for (const t of derived) unread.add(t.mint);
      break;
    }
  }
  for (const t of derived) {
    if (unread.has(t.mint)) continue;
    poolsOf.set(t.mint, (t.pools ?? []).map(p => known.get(p)).filter((p): p is CoinGeckoPool => p !== undefined && mintOfTokenId(p.relationships.base_token.data.id) === t.mint));
    readAts.set(t.mint, (t.pools ?? []).flatMap(address => poolReadAts.get(address) ?? []));
  }
  for (const t of targets.filter(t => t.pools === null)) {
    try {
      const answer = await coingecko.tokenPools(t.mint, r.ctx, r.signal);
      const own = answer.data
        .filter(p => mintOfTokenId(p.relationships.base_token.data.id) === t.mint)
        .sort((a, b) => (number(b.attributes.reserve_in_usd) ?? 0) - (number(a.attributes.reserve_in_usd) ?? 0))
        .slice(0, options.lookedUpPools);
      poolsOf.set(t.mint, own);
      readAts.set(t.mint, [iso(answer.raw.fetchedAt)]);
    } catch (error) {
      if (refusedKey(error)) return refused(error);
      if (unknownToken(error)) {
        poolsOf.set(t.mint, []);
        continue;
      }
      sourceReads.push(failedRead(r, module, `the pools of ${targets.length === 1 ? what : t.mint}`, error));
      unread.add(t.mint);
    }
  }

  /* 2. Each pool's daily candles; one failed pool leaves its token without a history (a partial peak would mislead). */
  const listed = targets.filter(t => !unread.has(t.mint) && (poolsOf.get(t.mint)?.length ?? 0) > 0);
  const missing = targets.filter(t => !unread.has(t.mint) && (poolsOf.get(t.mint)?.length ?? 0) === 0);
  const failed: string[] = [];
  let refusal: ProviderError | undefined;
  await Promise.all(
    listed.map(async t => {
      const pools = poolsOf.get(t.mint) ?? [];
      try {
        const until = Math.floor(Date.parse(t.created_at) / 1000) + LAUNCH_HOURS_DAYS * DAY_S;
        const before = until * 1000 < r.now().getTime() ? until : undefined;
        const answers = await Promise.all(
          pools.map(p => (options.launchDays === true ? coingecko.hourlyCandles(p.attributes.address, before, r.ctx, r.signal) : coingecko.dailyCandles(p.attributes.address, r.ctx, r.signal))),
        );
        if (answers.some(a => a.data.some(c => c[0] * 1000 > a.raw.fetchedAt.getTime()))) throw new Error("Candle timestamps extend beyond the provider response read time");
        const created = Math.floor(Date.parse(t.created_at) / 1000);
        const unit = options.launchDays === true ? 3600 : DAY_S;
        // With a full page, or a range older than the documented six-month request window,
        // an earliest candle after creation does not establish a lifetime peak or inactivity.
        const limited = answers.some(a => a.data.length >= 1000 || (options.launchDays !== true && a.raw.fetchedAt.getTime() - Date.parse(t.created_at) > 180 * DAY_S * 1000 && !a.data.some(c => c[0] <= created)));
        if (limited) throw new Error("Market history may be truncated before the first returned candle; the launch-to-read interval was not established");
        const at = [...(readAts.get(t.mint) ?? []), ...answers.map(a => iso(a.raw.fetchedAt))].sort()[0] ?? iso(r.now());
        const series = answers.map(a => a.data.filter(c => c[0] + unit > created));
        const days = options.launchDays === true ? launchDays(t.created_at, series) : mergeDays(series);
        histories.set(t.mint, historyOf(t, days, pools, options.activeVolumePct, { source: SOURCE.coingecko, read_at: at }));
      } catch (error) {
        if (refusedKey(error)) {
          refusal = error;
          return;
        }
        failed.push(t.mint);
        // The pool's current quote is independent of the failed historical read.
        if (options.launchDays !== true) {
          const quote = historyOf(t, [], pools, options.activeVolumePct, { source: SOURCE.coingecko, read_at: (readAts.get(t.mint) ?? []).sort()[0] ?? iso(r.now()) });
          if (quote.now !== null) quotes.set(t.mint, { ...quote.now, source: quote.source, read_at: quote.read_at });
        }
        if (failed.length === 1) sourceReads.push(failedRead(r, module, `the daily prices of ${targets.length === 1 ? what : `${what} (${t.mint.slice(0, 4)}… and any other that failed)`}`, error));
      }
    }),
  );
  if (refusal !== undefined) return refused(refusal);
  if (missing.length > 0) {
    sourceReads.push({
      module,
      what: targets.length === 1 ? subject : `the peak market cap and last active day of ${missing.length} of ${what}`,
      outcome: "not_found",
      detail: targets.length === 1 ? "CoinGecko lists no pool for this token" : "CoinGecko lists no pool for them",
      source: SOURCE.coingecko,
      read_at: poolsReadAt ?? iso(r.now()),
    });
  }
  return { histories, quotes, sourceReads, unlisted: new Set(missing.map(t => t.mint)), failed: new Set([...unread, ...failed]) };
}
