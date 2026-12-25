import { launchSurvivalSchema } from "../contract/study.js";
import { tradingAfter } from "../engine/launch-outcomes.js";
import { mintOfTokenId, TOKENS_PER_CALL, type CoinGeckoClient } from "../providers/coingecko.js";
import { CoinGeckoMarkets } from "../providers/coingecko-markets.js";
import type { DexScreenerClient } from "../providers/dexscreener.js";
import type { HeliusClient } from "../providers/helius.js";
import type { CallContext } from "../providers/meter.js";
import { pumpAddresses } from "../live/pump.js";
import { readMarketHistories, targetsOfLaunches } from "../live/launch-market.js";
import type { ReadContext } from "../live/read-context.js";
import { creationsPageSchema, keepCreations, PUMP_MINT_AUTHORITY, type Creation } from "./creations.js";
import { sampled } from "./sample.js";
import type { DueLaunch, NewLaunch, StudyStore } from "./store.js";
import { METHOD_VERSION, summarize } from "./summarize.js";

/*
 * The survival study's job (ADR 0038): count pump.fun's launches on chain, capture the other
 * launchpads' pools while megafilter still lists them, read each followed launch's market at 1, 7 and
 * 30 days of age, and keep a dated picture. Every step resumes where the last one stopped, and stops at
 * the day's caps.
 */

export const STUDY_JOB = "study";
/** Launchpads read from megafilter while young (dex ids confirmed in the spike, 2026-12-03). */
export const LISTED_DEXES = ["letsbonk-fun", "raydium-launchlab", "meteora-dbc", "bags-fm"] as const;
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;
/** Megafilter still lists the pools that faded until about two days of age: the capture's margin. */
const CAPTURE_BACK_HOURS = 34;
/** Pages of one megafilter window at most (20 pools each); a window that reaches it is recorded as cut. */
const MAX_PAGES = 60;
const CREDITS_PER_PAGE = 10;
const READ_BATCH = 50;

export type StudyDeps = {
  store: StudyStore;
  helius: HeliusClient;
  dex: DexScreenerClient;
  coingecko: CoinGeckoClient;
  now: () => Date;
  log: (message: string) => void;
  config: { samplePermille: Readonly<Record<string, number>>; dailyCredits: number; coingeckoDailyCalls: number; from: string };
  activeVolumePct: number;
};

export type StepReport = { step: string; done: number; stopped?: string };

const floorHour = (at: Date): Date => new Date(Math.floor(at.getTime() / HOUR_MS) * HOUR_MS);
const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * When a followed launch is read again: after the UTC day following its next milestone (1, 7, 30 days of
 * age) has begun, so that day's candle can count; null once its 30 days were read.
 */
export function nextReadAt(createdAt: Date, readAt: Date): Date | null {
  for (const days of [1, 7, 30]) {
    const due = createdAt.getTime() + days * DAY_MS;
    if (due > readAt.getTime()) return new Date(Math.floor(due / DAY_MS) * DAY_MS + DAY_MS + 6 * HOUR_MS);
  }
  return null;
}

export class StudyRunner {
  private readonly ctx: CallContext = { job: STUDY_JOB };

  constructor(private readonly d: StudyDeps) {}

  private async room(): Promise<{ credits: number; calls: number }> {
    const spent = await this.d.store.spentToday(STUDY_JOB, this.d.now());
    return { credits: this.d.config.dailyCredits - spent.heliusCredits, calls: this.d.config.coingeckoDailyCalls - spent.coingeckoCalls };
  }

  /** pump.fun's launches, hour by hour from the last one counted (or the study's first day), up to the last whole hour. */
  async countPump(options: { until?: Date; maxHours?: number } = {}): Promise<StepReport> {
    const counted = new Set((await this.d.store.hours()).filter(h => h.launchpad === "pump.fun").map(h => h.hour.getTime()));
    const end = floorHour(options.until ?? new Date(this.d.now().getTime() - HOUR_MS));
    /* Every whole hour from the study's first day not counted yet, oldest first: a gap left by a stop is filled. */
    const missing: Date[] = [];
    for (let t = new Date(`${this.d.config.from}T00:00:00Z`).getTime(); t < end.getTime(); t += HOUR_MS) if (!counted.has(t)) missing.push(new Date(t));
    let done = 0;
    for (const hour of missing) {
      if (done >= (options.maxHours ?? Number.POSITIVE_INFINITY)) break;
      if ((await this.room()).credits < 30 * CREDITS_PER_PAGE) return { step: "count", done, stopped: "daily Helius credits" };
      const creations = await this.creationsOf(hour);
      const fresh = new Map<string, Creation>();
      for (const c of creations) if (!fresh.has(c.mint)) fresh.set(c.mint, c);
      const rows: NewLaunch[] = await Promise.all(
        [...fresh.values()].map(async c => {
          const derived = await pumpAddresses(c.mint);
          return {
            mint: c.mint,
            launchpad: "pump.fun",
            cohort: "chain" as const,
            createdAt: new Date(c.at * 1000),
            creator: c.user,
            signature: c.signature,
            pools: [derived.bondingCurve, derived.pool],
            sampled: sampled(c.mint, "pump.fun", this.d.config.samplePermille),
            source: "helius-history",
            discoveredAt: this.d.now(),
          };
        }),
      );
      await this.d.store.saveLaunches(rows);
      await this.d.store.saveHour("pump.fun", hour, fresh.size, "helius-history", this.d.now());
      done++;
    }
    return { step: "count", done, ...(missing.length > done ? { stopped: `${missing.length - done} hours left` } : {}) };
  }

  private async creationsOf(hour: Date): Promise<Creation[]> {
    const since = Math.floor(hour.getTime() / 1000);
    const out: Creation[] = [];
    let paginationToken: string | undefined;
    for (;;) {
      const page = await this.d.helius.transactionsKept(
        PUMP_MINT_AUTHORITY,
        { since, until: since + 3599, limit: 100, ...(paginationToken === undefined ? {} : { paginationToken }) },
        keepCreations,
        creationsPageSchema,
        this.ctx,
      );
      out.push(...page.data.creations);
      if (page.data.paginationToken === null || page.data.transactions === 0) return out;
      paginationToken = page.data.paginationToken;
    }
  }

  /** The other launchpads' pools of each whole hour still within megafilter's margin, not yet captured. */
  async captureListed(): Promise<StepReport> {
    const now = this.d.now();
    let done = 0;
    for (const dex of LISTED_DEXES) {
      const last = await this.d.store.lastHour(dex);
      const earliest = floorHour(new Date(now.getTime() - CAPTURE_BACK_HOURS * HOUR_MS));
      let hour = last === undefined || last.getTime() < earliest.getTime() ? earliest : new Date(last.getTime() + HOUR_MS);
      const end = floorHour(new Date(now.getTime() - 2 * HOUR_MS));
      while (hour.getTime() < end.getTime()) {
        if ((await this.room()).calls < MAX_PAGES) return { step: "capture", done, stopped: "daily CoinGecko calls" };
        await this.captureHour(dex, hour, now);
        done++;
        hour = new Date(hour.getTime() + HOUR_MS);
      }
    }
    return { step: "capture", done };
  }

  private async captureHour(dex: string, hour: Date, now: Date): Promise<void> {
    /* Megafilter's window is in hours of age from now: two hours wide covers the whole clock hour. */
    const min = Math.max(0, Math.floor((now.getTime() - hour.getTime() - HOUR_MS) / HOUR_MS));
    const pools = new Map<string, NewLaunch>();
    let cut = false;
    for (let page = 1; page <= MAX_PAGES; page++) {
      const answer = await this.d.coingecko.megafilter(dex, { min, max: min + 2 }, page, this.ctx);
      if (answer.data.data.length === 0) break;
      const names = new Map((answer.data.included ?? []).map(t => [t.id, t.attributes]));
      for (const p of answer.data.data) {
        const created = p.attributes.pool_created_at === null || p.attributes.pool_created_at === undefined ? undefined : new Date(p.attributes.pool_created_at);
        if (created === undefined || created.getTime() < hour.getTime() || created.getTime() >= hour.getTime() + HOUR_MS) continue;
        const mint = mintOfTokenId(p.relationships.base_token.data.id);
        if (pools.has(mint)) continue;
        const token = names.get(p.relationships.base_token.data.id);
        pools.set(mint, {
          mint,
          launchpad: dex,
          cohort: "listed",
          createdAt: created,
          creator: null,
          signature: null,
          pools: [p.attributes.address],
          name: token?.name ?? null,
          symbol: token?.symbol ?? null,
          sampled: sampled(mint, dex, this.d.config.samplePermille),
          source: "coingecko",
          discoveredAt: now,
        });
      }
      if (page === MAX_PAGES) cut = true;
    }
    if (cut) this.d.log(`study: megafilter window of ${dex} at ${iso(hour)} reached ${MAX_PAGES} pages; the hour is cut`);
    await this.d.store.saveLaunches([...pools.values()]);
    await this.d.store.saveHour(dex, hour, pools.size, cut ? "coingecko-megafilter-cut" : "coingecko-megafilter", now);
  }

  /** Reads the followed launches that are due, in batches, within the day's caps. */
  async follow(options: { limit?: number } = {}): Promise<StepReport> {
    const due = await this.d.store.due(this.d.now(), options.limit ?? 600);
    let done = 0;
    for (let i = 0; i < due.length; i += READ_BATCH) {
      const room = await this.room();
      if (room.calls < READ_BATCH * 3) return { step: "follow", done, stopped: "daily CoinGecko calls" };
      if (room.credits < 10) return { step: "follow", done, stopped: "daily Helius credits" };
      done += await this.read(due.slice(i, i + READ_BATCH));
    }
    return { step: "follow", done };
  }

  private context(): ReadContext {
    return { helius: this.d.helius, dex: this.d.dex, markets: new CoinGeckoMarkets(this.d.coingecko), ctx: this.ctx, now: this.d.now, raws: new Map() };
  }

  private async read(batch: readonly DueLaunch[]): Promise<number> {
    const r = this.context();
    const now = this.d.now();
    /* Names for the drill-down and, for a launchpad CoinGecko describes, whether the token graduated. */
    const tokens = new Map<string, { name: string | null; symbol: string | null; completed: boolean | null }>();
    const askTokens = batch.filter(l => l.name === null || l.cohort === "listed");
    for (let i = 0; i < askTokens.length; i += TOKENS_PER_CALL) {
      try {
        const answer = await this.d.coingecko.tokensMulti(askTokens.slice(i, i + TOKENS_PER_CALL).map(l => l.mint), this.ctx);
        for (const t of answer.data) {
          tokens.set(t.attributes.address, { name: t.attributes.name ?? null, symbol: t.attributes.symbol ?? null, completed: t.attributes.launchpad_details?.completed ?? null });
        }
      } catch (error) {
        this.d.log(`study: tokens/multi failed, names wait for the next read: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    await this.d.store.setNames(
      batch.filter(l => l.name === null && tokens.has(l.mint)).map(l => ({ mint: l.mint, name: tokens.get(l.mint)?.name ?? null, symbol: tokens.get(l.mint)?.symbol ?? null })),
    );

    const { targets } = await targetsOfLaunches(r, "deployer", batch.map(l => ({ mint: l.mint, created_at: iso(l.createdAt) })));
    const byMint = new Map(batch.map(l => [l.mint, l]));
    const own = targets.map(t => ({ ...t, pools: byMint.get(t.mint)?.pools ?? t.pools }));
    const read = await readMarketHistories(r, "deployer", own, "the study's launches", { activeVolumePct: this.d.activeVolumePct, lookedUpPools: 3, launchDays: true });
    let done = 0;
    for (const launch of batch) {
      if (read.failed.has(launch.mint)) {
        if (launch.read) await this.d.store.retryLater(launch.mint, new Date(now.getTime() + 6 * HOUR_MS));
        else
          await this.d.store.saveOutcome({
            mint: launch.mint,
            state: "failed",
            readAt: now,
            ageDays: (now.getTime() - launch.createdAt.getTime()) / DAY_MS,
            source: "coingecko",
            nextReadAt: new Date(now.getTime() + 6 * HOUR_MS),
          });
        continue;
      }
      const h = read.histories.get(launch.mint);
      const readAt = h === undefined ? now : new Date(h.read_at);
      const created = iso(launch.createdAt);
      const last = h?.last_active_at ?? null;
      const trading = (days: number) => tradingAfter(created, last, iso(readAt), days);
      const canonical = launch.cohort === "chain" ? launch.pools[1] : undefined;
      await this.d.store.saveOutcome({
        mint: launch.mint,
        state: h === undefined ? "unlisted" : "history",
        readAt,
        ageDays: (readAt.getTime() - launch.createdAt.getTime()) / DAY_MS,
        peakUsd: h?.peak?.value ?? null,
        peakAt: h?.peak === null || h?.peak === undefined ? null : new Date(h.peak.at),
        nowUsd: h?.now?.value ?? null,
        lastActiveAt: last === null ? null : new Date(last),
        activeDays: h?.active_days ?? 0,
        tradingD1: trading(1),
        tradingD7: trading(7),
        tradingD30: trading(30),
        /* pump.fun: CoinGecko lists its canonical PumpSwap pool only after the migration. Others: CoinGecko's launchpad details. */
        graduated: h === undefined ? null : canonical !== undefined ? h.listed.includes(canonical) : (tokens.get(launch.mint)?.completed ?? null),
        path: h?.path ?? null,
        pool: h?.pool ?? null,
        source: "coingecko",
        nextReadAt: nextReadAt(launch.createdAt, readAt),
      });
      done++;
    }
    return done;
  }

  /** A dated picture from every followed launch read so far (rule 5: a new row each time). */
  async snapshot(): Promise<StepReport> {
    const rows = await this.d.store.rows(new Date(`${this.d.config.from}T00:00:00Z`));
    const payload = launchSurvivalSchema.parse(
      summarize({ rows, hours: await this.d.store.hours(), samplePermille: this.d.config.samplePermille, activeVolumePct: this.d.activeVolumePct, takenAt: this.d.now() }),
    );
    await this.d.store.saveSnapshot(payload, this.d.now(), METHOD_VERSION);
    return { step: "snapshot", done: rows.length };
  }

  /** One pass of the hourly job: count, capture, read what is due, and the day's picture once a day. */
  async pass(): Promise<StepReport[]> {
    const reports: StepReport[] = [];
    for (const step of [() => this.countPump({ maxHours: 48 }), () => this.captureListed(), () => this.follow()]) {
      try {
        reports.push(await step());
      } catch (error) {
        reports.push({ step: "error", done: 0, stopped: error instanceof Error ? error.message : String(error) });
      }
    }
    const today = this.d.now().toISOString().slice(0, 10);
    if ((await this.d.store.snapshot(today)) === undefined) reports.push(await this.snapshot());
    return reports;
  }
}
