import { readCustody } from "./custody.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { ModuleId } from "../contract/index.js";
import type { CaseAnalysis } from "../domain/analysis.js";
import { caseFactsSchema, type CaseFacts, type HistoryRead, type LaunchFact, type LabelFact, type MarketReading, type SourceRead, type TransactionFact, type WalletFact } from "../domain/facts.js";
import { type ModuleReading, type ModuleSource, type ReadRequest } from "../demo/demo-source.js";
import { analyzeCase, leavesIncomplete } from "../engine/analyze.js";
import { ENGINE_CONFIG, type EngineConfig } from "../engine/config.js";
import { presentModule } from "../presenters/index.js";
import { LIVE_MODULES, presentNotLive, presentUnavailable, type LivePresented } from "../presenters/live.js";
import type { MarketHistorySource } from "../providers/market-history.js";
import type { DexScreenerClient } from "../providers/dexscreener.js";
import type { GoPlusClient } from "../providers/goplus.js";
import type { HeliusClient } from "../providers/helius.js";
import type { JupiterClient } from "../providers/jupiter.js";
import type { TokenMetadataClient } from "../providers/token-metadata.js";
import type { WaybackClient } from "../providers/wayback.js";
import type { XClient } from "../providers/x.js";
import type { EvidenceStore } from "../store/live-store.js";
import { addressesToRecall, type MemoryStore } from "../store/memory-store.js";
import { count, percent, shareValue } from "../format/index.js";
import { template } from "../text/templates.js";
import { readHistory } from "./history.js";
import { readMarketHistories, targetOfToken, type HistoryOptions } from "./launch-market.js";
import { readLaunches } from "./launches.js";
import { readLinks, readSocial, type LinksRead, type SocialRead } from "./social.js";
import { readThirdParty } from "./third-party.js";
import {
  failedRead,
  readHolders,
  readHolderCount,
  readMarket,
  readOwnerLabels,
  readToken,
  readWalletActivity,
  SOURCE,
  type HoldersRead,
  type ReadContext,
  type TokenRead,
} from "./readers.js";
import { mergeFacts, readTrace } from "./trace.js";

/** How much of each case live mode reads. Each number is a cost/coverage trade-off (ADR 0017, 0018). */
export type LiveConfig = {
  /** Largest holders whose funding and token activity are read. */
  topHolders: number;
  /** Pages of 10,000 token accounts read for the holder list (beyond that, a gap). */
  maxHolderPages: number;
  /** First transactions read per wallet to find its funding. */
  firstTransactions: number;
  /** Latest token transactions read per wallet to find direct transfers. */
  tokenTransactions: number;
  /** Wallets read at once. */
  concurrency: number;
  /** Transactions per hour from which an unlabeled wallet is treated as a service. */
  highActivityPerHour: number;
  /** Transactions per page of history the funding trace reads. */
  tracePageSize: number;
  /** Pages of history the trace reads per case, and per wallet. */
  traceMaxReads: number;
  traceMaxReadsPerWallet: number;
  /** After this long from the start of the module, the trace starts no new round. */
  traceTimeMs: number;
  /** After this long from the start of the module, social reads no more captures. */
  socialTimeMs: number;
  /** Profile captures and captured posts read per case, and captures listed per query. */
  socialProfileReads: number;
  socialPostReads: number;
  socialCdxLimit: number;
  /** Earlier launches of the deployer read (the most recent ones). */
  maxLaunches: number;
  /** Transactions one Parsed Events scan reads at most. */
  scanMaxTransactions: number;
  /** Pages of the scan of what the deployer did with its earlier launches. */
  launchActivityPages: number;
  /** Share of a token's busiest day's volume a day needs to count as active (ADR 0037). */
  launchActiveVolumePct: number;
  /** Pools read for a token whose pools are not derived (ADR 0037). */
  launchLookedUpPools: number;
};

export type LiveDeps = {
  helius: HeliusClient;
  dex: DexScreenerClient;
  jupiter?: JupiterClient;
  /** Phase 3 sources (ADR 0019, 0020). Without one, the module says it was not read. */
  goplus?: GoPlusClient;
  wayback?: WaybackClient;
  metadata?: TokenMetadataClient;
  x?: XClient;
  /** Market history after launch (ADR 0037): the peak and last active day of the token and of the deployer's launches. */
  markets?: MarketHistorySource;
  evidence: EvidenceStore;
  /** Cross-case memory (ADR 0032): what earlier cases saw of this case's addresses, and what this one adds. */
  memory?: MemoryStore;
  config: LiveConfig;
  /** The engine's thresholds, with the trace depth set from the environment. */
  engine?: EngineConfig;
  now?: () => Date;
};

const T = {
  notFound: template("live.reason.not_found", () => "No token mint exists at this address.", [{}]),
  unavailable: template(
    "live.reason.unavailable",
    (p: { detail: string }) => `The token could not be read (${p.detail}). The next refresh retries it.`,
    [{ detail: "helius getMultipleAccounts: timeout: no answer within 8000 ms" }],
  ),
  /* Coverage said, never implied (audit 2026-11-17): "no group" among the largest holders is not "no group". */
  holdersBeyond: template(
    "live.holders.beyond",
    (p: { wallets: string; pct: string }) => `the activity of the ${p.wallets} smaller holders (${p.pct}% of the supply together)`,
    [{ wallets: "41", pct: "5.2" }],
  ),
  holdersBeyondDetail: template(
    "live.holders.beyond_detail",
    (p: { top: number }) => `the case reads links and funding for the ${p.top} largest holders, so a group among smaller holders would not show here`,
    [{ top: 20 }],
  ),
  holdersCut: template(
    "live.holders.cut",
    (p: { pages: number }) => `the holder list stops after ${p.pages} pages of 10,000 token accounts`,
    [{ pages: 20 }],
  ),
};

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/** The modules whose findings and gaps a module's facts can support (what was read for it). */
const SCOPE: Partial<Record<ModuleId, readonly ModuleId[]>> = {
  overview: ["overview", "security", "holders"],
  security: ["overview", "security", "holders"],
  holders: ["overview", "security", "holders"],
  deployer: ["deployer"],
  funding: ["overview", "security", "holders", "funding"],
  social: ["social"],
  summary: ["overview", "security", "holders", "deployer", "funding", "social", "summary"],
  /* Saved cases: the values a snapshot freezes (holders, market cap, groups, the deployer's balance, the bio), read like the modules they come from. */
  cases: ["overview", "security", "holders", "cases"],
};

/** Facts read once per build and shared by the modules that need them. */
type Part = {
  social?: SocialRead;
  links?: LinksRead;
  thirdParty?: CaseFacts["third_party_checks"];
  transactions: TransactionFact[];
  wallets: WalletFact[];
  history_reads: HistoryRead[];
  holdings: CaseFacts["holdings"];
  market: MarketReading[];
  marketPath?: NonNullable<CaseFacts["market_path"]>;
  launches: LaunchFact[];
  sourceReads: SourceRead[];
};
const EMPTY: Part = { transactions: [], wallets: [], history_reads: [], holdings: [], market: [], launches: [], sourceReads: [] };

/**
 * Live mode (DATA_MODE=live): overview, security, holders, deployer, funding and summary read real
 * sources through the metered providers (with a credit budget per build), the engine of stage 4
 * derives what they show, and the presenters put it in contract shape. Saved cases reads the values a
 * snapshot freezes from the same shared reads (no extra credits); the list of a user's cases is not
 * kept yet, so it is empty, never GRAIN's. A provider that
 * fails, or a budget that runs out, leaves its module partial with the gap the engine writes for it.
 */
export class LiveModuleSource implements ModuleSource {
  private readonly now: () => Date;
  private readonly engine: EngineConfig;

  constructor(private readonly deps: LiveDeps) {
    this.now = deps.now ?? (() => new Date());
    this.engine = deps.engine ?? ENGINE_CONFIG;
  }

  async read(module: ModuleId, request: ReadRequest): Promise<ModuleReading> {
    /* x-demo-fault is a demo tool: live builds never obey it, whatever a job carries (hardening B9). */
    const build = request.build;
    if (build === undefined) throw new Error(`live source: no build for ${module}`);
    if (!LIVE_MODULES.includes(module)) return this.reading(presentNotLive(module));
    /* Watchlists: watches and alerts travel through their routes, written by the watch service (ADR 0021). */
    if (module === "watchlists") return { payload: {}, sources: ["watch-service"], readAt: this.now(), partial: false, gaps: [], cites: [], explain: [] };

    const started = this.now().getTime();
    const r: ReadContext = {
      helius: this.deps.helius,
      ...(this.deps.goplus === undefined ? {} : { goplus: this.deps.goplus }),
      ...(this.deps.wayback === undefined ? {} : { wayback: this.deps.wayback }),
      ...(this.deps.metadata === undefined ? {} : { metadata: this.deps.metadata }),
      ...(this.deps.x === undefined ? {} : { x: this.deps.x }),
      ...(this.deps.markets === undefined ? {} : { markets: this.deps.markets }),
      dex: this.deps.dex,
      ...(this.deps.jupiter === undefined ? {} : { jupiter: this.deps.jupiter }),
      ctx: { caseId: build.caseId, buildId: build.id, module, ...(build.refresh === true ? { fresh: true } : {}) },
      signal: request.signal,
      now: this.now,
      raws: await this.once(build, "raws", async () => new Map()),
    };
    const token = await this.once(build, "token", () => readToken(r, build.mint, module));
    if (!token.ok) {
      const market = module === "overview" ? await readMarket(r, build.mint, module) : { readings: [] };
      const reason = token.reason === "not_found" ? T.notFound({}) : T.unavailable({ detail: token.detail });
      return this.reading(presentUnavailable(module, { mint: build.mint, reason, market: market.readings }));
    }

    const facts = await this.gather(module, r, token, build.caseId, build, started);
    const parsed = caseFactsSchema.safeParse(facts);
    if (!parsed.success) throw new Error(`live facts of ${module} are invalid: ${z.prettifyError(parsed.error)}`);
    return this.analyzeAndPresent(module, build.caseId, parsed.data, r);
  }

  /**
   * The groups of related wallets of a token, read now, for the watch service's concentration job
   * (ADR 0021): the holders module's reads and engine, under a build id of its own, so they get
   * their own budget. Null when the token or its holder list cannot be read.
   */
  async readGroups(mint: string): Promise<{ groups: { members: string[]; pct: number }[]; readAt: string } | null> {
    const build = { id: randomUUID() };
    const r: ReadContext = {
      helius: this.deps.helius,
      dex: this.deps.dex,
      ...(this.deps.jupiter === undefined ? {} : { jupiter: this.deps.jupiter }),
      ctx: { caseId: `watch:${mint}`, buildId: build.id, module: "holders" },
      now: this.now,
      raws: new Map(),
    };
    const token = await readToken(r, mint, "holders");
    if (!token.ok) return null;
    const part = await this.holdersPart(r, token, build);
    if (part.holdings.length === 0) return null;
    const analysis = analyzeCase(this.facts(token, `watch:${mint}`, part, []), this.engine);
    const supply = BigInt(token.token.supply_raw);
    return {
      groups: analysis.groups.map(g => ({ members: [...g.members].sort(), pct: supply === 0n ? 0 : Number((BigInt(g.raw) * 10000n) / supply) / 100 })),
      readAt: part.holdings[0]?.read_at ?? iso(this.now()),
    };
  }

  /**
   * Reads shared by the modules of one build, each started once: the holder list (Helius
   * pagination keys change from one request to the next, so two scans would each read every page),
   * the holders' activity, the deployer's history and launches, and the trace. Kept while the
   * build's modules run, then dropped; a part that fails is not kept.
   */
  private readonly parts = new Map<string, Promise<unknown>>();

  private once<T>(build: { id: string }, name: string, start: () => Promise<T>): Promise<T> {
    const key = `${build.id}:${name}`;
    let running = this.parts.get(key) as Promise<T> | undefined;
    if (running === undefined) {
      running = start();
      this.parts.set(key, running);
      const forget = () => setTimeout(() => this.parts.delete(key), 120_000).unref();
      running.then(forget, () => this.parts.delete(key));
    }
    return running;
  }

  private scan(r: ReadContext, token: CaseFacts["token"], build: { id: string }): Promise<HoldersRead> {
    return this.once(build, "holder-list", () => readHolders(r, token.mint, token.token_program, this.deps.config.maxHolderPages));
  }

  /** The holder list as facts of `module`, with the cut said when the list stops early. */
  private async holderList(r: ReadContext, token: CaseFacts["token"], build: { id: string }, module: ModuleId): Promise<Part> {
    try {
      const holders = await this.scan(r, token, build);
      const sourceReads: SourceRead[] = holders.complete
        ? []
        : [{ module, what: "the rest of the holder list", outcome: "truncated", detail: T.holdersCut({ pages: holders.pages }), source: SOURCE.rpc, read_at: holders.readAt }];
      const labels = await this.once(build, "holder-labels", () => readOwnerLabels(r, holders.holdings.slice(0, this.deps.config.topHolders).map(h => h.owner).filter(a => a !== token.pool && a !== token.bonding_curve), holders.readAt));
      return { ...EMPTY, holdings: holders.holdings, wallets: labels.wallets, market: [{ field: holders.complete ? "holder_count" : "observed_holder_count", value: String(holders.count), source: SOURCE.rpc, read_at: holders.readAt }], sourceReads: [...sourceReads, ...labels.sourceReads.map(s => ({ ...s, module }))] };
    } catch (error) {
      return { ...EMPTY, sourceReads: [failedRead(r, module, "the holder list", error)] };
    }
  }

  /** Holders: the list, who owns the largest accounts, their funding and token transfers, busy funders. */
  private holdersPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }): Promise<Part> {
    return this.once(build, "holders", async () => {
      const list = await this.holderList(r, token.token, build, "holders");
      if (list.holdings.length === 0) return list;
      const known = new Map<string, WalletFact>(token.wallets.map(w => [w.address, w]));
      const readAt = list.holdings[0]?.read_at ?? iso(this.now());
      const top = list.holdings.slice(0, this.deps.config.topHolders).map(h => h.owner).filter(owner => !known.has(owner));
      const owners = { wallets: list.wallets, sourceReads: [] };
      for (const w of owners.wallets) known.set(w.address, w);
      const isKnown = (address: string) => (known.get(address)?.labels.length ?? 0) > 0;
      const caseTop = top.filter(owner => !isKnown(owner));
      const activity = await readWalletActivity(r, [...new Set([...caseTop, token.token.creator])], token.token.mint, isKnown, this.deps.config, {
        address: token.token.creator,
        createdAt: token.token.created_at,
      });
      const transactions = [...token.transactions, ...activity.transactions];
      const busy = await this.highActivity(r, transactions, new Set(list.holdings.map(h => h.owner)), token.token, isKnown);
      return {
        ...list,
        transactions: activity.transactions,
        wallets: [...owners.wallets, ...activity.wallets, ...busy.wallets],
        history_reads: activity.historyReads,
        sourceReads: [...list.sourceReads, ...owners.sourceReads, ...activity.sourceReads, ...busy.sourceReads, ...this.beyondTop(list, token.token, readAt)],
      };
    });
  }

  private beyondTop(list: Part, token: CaseFacts["token"], readAt: string): SourceRead[] {
    return beyondTopHolders(list.holdings, token.supply_raw, this.deps.config.topHolders, readAt);
  }

  /**
   * The deployer: its first transactions (the first SOL it received: who funded it first, and only
   * that sender), the transactions right before the create, its moves of the token, and its earlier
   * launches with what it did with each allocation.
   */
  private deployerPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }): Promise<Part> {
    return this.once(build, "deployer", async () => {
      const creator = token.token.creator;
      const known = new Set(token.wallets.map(w => w.address));
      const isKnown = (address: string) => known.has(address);
      const sourceReads: SourceRead[] = [];
      const parts: Part[] = [];
      try {
        const first = await readHistory(r, creator, { order: "asc", limit: this.deps.config.firstTransactions }, { mint: token.token.mint, isKnownAccount: isKnown });
        parts.push({
          ...EMPTY,
          transactions: first.transactions,
          wallets: [...first.wallets, ...(first.oldest === undefined ? [] : [{ address: creator, labels: [], first_seen_at: first.oldest }])],
          history_reads: [first.read],
        });
      } catch (error) {
        sourceReads.push(failedRead(r, "deployer", "the deployer's first transactions", error));
      }
      const activity = await readWalletActivity(r, [creator], token.token.mint, isKnown, this.deps.config, { address: creator, createdAt: token.token.created_at }, "deployer");
      parts.push({ ...EMPTY, transactions: activity.transactions, wallets: activity.wallets, history_reads: activity.historyReads, sourceReads: activity.sourceReads });
      /*
       * What it did with this token after the create: its history from the create on (the page the trace
       * reads too). Its latest token activity alone misses the sales of a deployer that kept trading.
       */
      let after: Awaited<ReturnType<typeof readHistory>> | undefined;
      try {
        after = await readHistory(r, creator, { order: "asc", since: token.token.created_at, limit: this.deps.config.tracePageSize }, { mint: token.token.mint, isKnownAccount: isKnown });
        parts.push({ ...EMPTY, transactions: after.transactions, wallets: after.wallets, history_reads: [after.read] });
      } catch (error) {
        sourceReads.push(failedRead(r, "deployer", "the deployer's moves of the token after the create", error));
      }
      const launches = await readLaunches(r, token.token, {
        maxLaunches: this.deps.config.maxLaunches,
        maxScanned: this.deps.config.scanMaxTransactions,
        activityPages: this.deps.config.launchActivityPages,
        history: this.historyOptions(),
      });
      parts.push({ ...EMPTY, transactions: launches.transactions, wallets: launches.wallets, launches: launches.launches, sourceReads: launches.sourceReads });
      const list = await this.holderList(r, token.token, build, "deployer");
      const held = list.holdings.filter(h => h.owner === creator);
      parts.push(list);
      const joined = joinParts([...parts, { ...EMPTY, sourceReads }]);
      /* If what was read does not add up to what it holds today, the moves past the page read are a gap. */
      const flow = tokenFlow(joined.transactions, creator, token.token.mint);
      const holds = held.reduce((sum, h) => sum + BigInt(h.raw), 0n);
      if (after !== undefined && after.read.to !== null && flow !== holds && list.holdings.length > 0) {
        joined.sourceReads.push({
          module: "deployer",
          what: `the deployer's moves of ${token.token.symbol} after ${after.read.to.slice(0, 10)}`,
          outcome: "truncated",
          detail: `one page of ${this.deps.config.tracePageSize} transactions from the create on is read, and what it shows does not add up to what the deployer holds today`,
          source: SOURCE.history,
          read_at: after.read.read_at,
        });
      }
      return joined;
    });
  }

  /** The funding trace over the holders' facts: the engine asks, this reads, round by round. */
  private tracePart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }, caseId: string, started: number): Promise<Part> {
    return this.once(build, "trace", async () => {
      const holders = joinParts(await Promise.all([this.holdersPart(r, token, build), this.deployerPart(r, token, build), this.custodyPart(r, token, build)]));
      const base = this.facts(token, caseId, holders, []);
      const trace = await readTrace(r, base, {
        engine: this.engine,
        caseWallets: new Set([token.token.creator, ...holders.holdings.map(h => h.owner)]),
        pageSize: this.deps.config.tracePageSize,
        maxReads: this.deps.config.traceMaxReads,
        maxReadsPerWallet: this.deps.config.traceMaxReadsPerWallet,
        concurrency: this.deps.config.concurrency,
        highActivityPerHour: this.deps.config.highActivityPerHour,
        deadline: started + this.deps.config.traceTimeMs,
      });
      const known = new Set(base.transactions.map(t => t.signature));
      const reads = new Set(base.history_reads ?? []);
      return {
        ...EMPTY,
        transactions: trace.facts.transactions.filter(t => !known.has(t.signature)),
        wallets: trace.facts.wallets,
        history_reads: (trace.facts.history_reads ?? []).filter(h => !reads.has(h)),
        sourceReads: trace.sourceReads,
      };
    });
  }

  private async gather(
    module: ModuleId,
    r: ReadContext,
    token: Extract<TokenRead, { ok: true }>,
    caseId: string,
    build: { id: string },
    started: number,
  ): Promise<CaseFacts> {
    // One accounting snapshot per build: later modules cannot silently discover different creator flows.
    const reads: Promise<Part>[] = [this.once(build, "accounting", async () => joinParts(await Promise.all([
      this.holdersPart(r, token, build), this.deployerPart(r, token, build),
      this.custodyPart(r, token, build), this.tracePart(r, token, build, caseId, started),
    ])))];
    if (module !== "holders" && module !== "funding" && module !== "social") {
      reads.push(this.once(build, "market", () => readMarket(r, token.token.mint, "overview"))
        .then(market => ({ ...EMPTY, market: market.readings, sourceReads: market.sourceReads.map(s => ({ ...s, module })) })));
    }
    if (module === "overview" || module === "holders") {
      reads.push(this.once(build, "third-party-holder-count", () => readHolderCount(r, token.token.mint, "overview"))
        .then(count => ({ ...EMPTY, market: count.readings, sourceReads: module === "overview" ? count.sourceReads : [] })));
    }
    if (module === "social" || module === "summary" || module === "cases") reads.push(this.socialPart(r, token, build, started));
    if (module === "security" || module === "summary") reads.push(this.thirdPartyPart(r, token, build));
    if (module === "overview" || module === "deployer") reads.push(this.historyPart(r, token, build));
    if (module === "overview" || module === "social" || module === "summary") reads.push(this.linksPart(r, token, build));
    const parts = await Promise.all(reads);
    return this.facts(token, caseId, joinParts(parts), await this.deps.evidence.aliases(caseId));
  }

  private custodyPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }): Promise<Part> {
    return this.once(build, "custody", async () => {
      const deployer = await this.deployerPart(r, token, build);
      const read = await readCustody(r, [...token.transactions, ...deployer.transactions], token.token.mint);
      return { ...EMPTY, wallets: read.wallets, sourceReads: read.sourceReads };
    });
  }

  private historyOptions(): HistoryOptions {
    return { activeVolumePct: this.deps.config.launchActiveVolumePct, lookedUpPools: this.deps.config.launchLookedUpPools };
  }

  /**
   * The case token's peak market cap and its day (ADR 0037), once per build (overview and deployer).
   * Without a market history source nothing is read and nothing is claimed: the overview never says a peak it did not read.
   */
  private historyPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }): Promise<Part> {
    return this.once(build, "market-history", async () => {
      if (r.markets === undefined) return EMPTY;
      const read = await readMarketHistories(r, "overview", [await targetOfToken(token.token)], token.token.symbol, this.historyOptions());
      const h = read.histories.get(token.token.mint);
      const market: MarketReading[] = [];
      if (h?.peak) market.push({ field: "peak_market_cap_usd", value: h.peak.value, at: h.peak.at, source: h.source, read_at: h.read_at });
      if (h?.now) market.push({ field: "market_cap_usd", value: h.now.value, source: h.source, read_at: h.read_at });
      const quote = read.quotes?.get(token.token.mint);
      if (quote) market.push({ field: "market_cap_usd", ...quote });
      if (h) market.push({ field: "market_active_days", value: String(h.active_days), ...(h.last_active_at ? { at: h.last_active_at } : {}), source: h.source, read_at: h.read_at });
      return { ...EMPTY, market, sourceReads: read.sourceReads,
        ...(h === undefined ? {} : { marketPath: { path: h.path, pool: h.pool, peak_at: h.peak?.at ?? null, last_active_at: h.last_active_at, source: h.source, read_at: h.read_at } }),
      };
    });
  }

  /** GoPlus's check of the token, once per build (security and summary). */
  private thirdPartyPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }): Promise<Part> {
    return this.once(build, "third-party", async () => {
      const read = await readThirdParty(r, token.token.mint);
      return { ...EMPTY, thirdParty: read.checks, sourceReads: read.sourceReads };
    });
  }

  /** The creator's links from the metadata JSON, once per build (overview, social, summary). */
  private linksPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }): Promise<Part> {
    return this.once(build, "links", async () => ({ ...EMPTY, links: await readLinks(r, token.metadataUri) }));
  }

  /** The linked account in the archives, once per build (social, summary). */
  private socialPart(r: ReadContext, token: Extract<TokenRead, { ok: true }>, build: { id: string }, started: number): Promise<Part> {
    return this.once(build, "social", async () => {
      const links = (await this.linksPart(r, token, build)).links ?? { links: {}, readAt: iso(this.now()), coverage: [], sourceReads: [] };
      const social = await readSocial(r, token.token, links, {
        profileReads: this.deps.config.socialProfileReads,
        postReads: this.deps.config.socialPostReads,
        cdxLimit: this.deps.config.socialCdxLimit,
        deadline: started + this.deps.config.socialTimeMs,
      });
      return { ...EMPTY, social, sourceReads: social.sourceReads };
    });
  }

  /** The facts of a module: the token's reads and the parts it gathered. Holdings come from one part only. */
  private facts(token: Extract<TokenRead, { ok: true }>, caseId: string, part: Part, aliases: CaseFacts["aliases"]): CaseFacts {
    const links = part.links?.links ?? part.social?.links;
    const base: CaseFacts = {
      case_id: caseId,
      cutoff: iso(this.now()),
      token: links === undefined ? token.token : { ...token.token, links },
      wallets: token.wallets,
      transactions: token.transactions,
      history_reads: [],
      inflow_summaries: [],
      holdings: part.holdings,
      account_reads: token.accountReads,
      /* A failed metadata read is said once: by social when it ran, by the links part otherwise. */
      source_reads: [...token.sourceReads, ...part.sourceReads, ...(part.social === undefined ? (part.links?.sourceReads ?? []) : [])],
      market: part.market,
      ...(part.marketPath === undefined ? {} : { market_path: part.marketPath }),
      scores: [],
      launches: part.launches,
      ...(part.thirdParty === undefined ? {} : { third_party_checks: part.thirdParty }),
      social: part.social?.social ?? null,
      ...(part.social === undefined ? {} : { social_link: part.social.link, coverage: part.social.coverage }),
      snapshots: [],
      offchain_claims: [],
      aliases,
      ...(token.launchWindow === null ? {} : { launch_window: token.launchWindow }),
    };
    return mergeFacts(base, { transactions: part.transactions, wallets: part.wallets, history_reads: part.history_reads });
  }

  /**
   * Wallets of the case that sent SOL to another wallet of the case are checked for activity: one that
   * signed `highActivityPerHour` transactions or more in the hour around that transfer is labeled
   * `high_activity`, so the engine treats it as a service (weak links, never a group). The Wallet API
   * that labels exchanges is not available on this plan; this keeps an unlabeled hot wallet from
   * making a cluster. The hour around the transfer, not today: hot wallets rotate (seen live: a
   * wallet with 1,000+ transactions in that hour signs 4 an hour a year later).
   */
  private async highActivity(
    r: ReadContext,
    transactions: TransactionFact[],
    holders: Set<string>,
    token: CaseFacts["token"],
    isKnown: (address: string) => boolean,
  ): Promise<{ wallets: WalletFact[]; sourceReads: SourceRead[] }> {
    const caseWallets = new Set([...holders, token.creator]);
    for (const t of transactions) for (const m of t.moves) if (m.asset === "SOL" && m.to === token.creator && t.at <= token.created_at) caseWallets.add(m.from);
    const firstSend = new Map<string, string>();
    for (const t of transactions) {
      if (t.kind !== "transfer") continue;
      for (const m of t.moves) {
        if (m.asset !== "SOL" || !caseWallets.has(m.from) || !caseWallets.has(m.to) || m.from === m.to || isKnown(m.from)) continue;
        const seen = firstSend.get(m.from);
        if (seen === undefined || t.at < seen) firstSend.set(m.from, t.at);
      }
    }
    const wallets: WalletFact[] = [];
    try {
      for (const [sender, at] of firstSend) {
        const t = Math.floor(Date.parse(at) / 1000);
        const page = await r.helius.signatures(sender, { sortOrder: "desc", limit: 1000, from: t - 1800, to: t + 1800 }, r.ctx, r.signal);
        const count = page.data.data.length;
        if (count < this.deps.config.highActivityPerHour) continue;
        const label: LabelFact = {
          label: `high-activity wallet (${count >= 1000 ? "1,000+" : count} transactions in the hour around its transfer), no third-party label`,
          category: "high_activity",
          label_source: "helius-activity",
          read_at: iso(page.raw.fetchedAt),
        };
        wallets.push({ address: sender, labels: [label] });
      }
      return { wallets, sourceReads: [] };
    } catch (error) {
      return { wallets, sourceReads: [failedRead(r, "holders", "the activity of wallets that fund other holders", error)] };
    }
  }

  /**
   * Engine, aliases, presenter. New evidence gets its alias in the case's store under a lock, so two
   * modules building at once never give one alias to two pieces of evidence; the engine then runs
   * again with every alias known, and the module is presented from that analysis. The summary is
   * partial when any module it is built from is: it says which reads are missing.
   */
  private async analyzeAndPresent(module: ModuleId, caseId: string, read: CaseFacts, r: ReadContext): Promise<ModuleReading> {
    const scope = SCOPE[module] ?? [module];
    /* What earlier cases saw of this case's addresses, before the first run: their evidence gets aliases like the rest. */
    const prior = this.deps.memory === undefined ? [] : await this.deps.memory.priorFor(addressesToRecall(read), caseId);
    const facts: CaseFacts = prior.length === 0 ? read : { ...read, prior_observations: prior };
    const first = scopeToLive(analyzeCase(facts, this.engine), scope);
    const priorKeys = new Set(facts.aliases.map(a => a.key));
    const fresh = first.evidence
      .filter(e => !priorKeys.has(e.key))
      .map(e => ({ key: e.key, series: e.kind === "social" ? ("S" as const) : ("E" as const) }));
    const aliases = fresh.length === 0 ? facts.aliases : await this.deps.evidence.reserve(caseId, fresh);
    const withAliases: CaseFacts = { ...facts, aliases };
    const analysis = scopeToLive(analyzeCase(withAliases, this.engine), scope);
    const { module: presented, evidence } = presentModule({ facts: withAliases, analysis, view: null, saved: [] }, module);

    const raws = presented.cites.flatMap(alias => {
      const e = analysis.evidence.find(x => x.alias === alias);
      if (e === undefined) return [];
      const keys = e.kind === "tx" ? e.signatures.map(s => `tx:${s}`) : e.kind === "account" ? [`account:${e.account}:${e.slot}`] : [];
      return keys.flatMap(k => {
        const ref = r.raws.get(k);
        return ref === undefined ? [] : [{ alias, rawId: ref.id }];
      });
    });
    /* The full signatures behind each cited tx (C02), so the page can open them in an explorer. */
    const signatures = Object.fromEntries(
      analysis.evidence.flatMap(e => (e.kind === "tx" && e.alias in evidence ? [[e.alias, e.signatures] as const] : [])),
    );
    await this.deps.evidence.save(caseId, evidence, raws, signatures, r.ctx.buildId);
    /* The summary reads every module: what it shows of the case's addresses goes into the memory for later cases. */
    if (module === "summary" && this.deps.memory !== undefined) await this.deps.memory.record(caseId, withAliases, analysis);
    const missing = module === "summary" ? analysis.gaps.filter(g => g.module !== "summary" && leavesIncomplete(g)) : [];
    return {
      payload: presented.payload,
      sources: presented.sources,
      /* When its data was read (the oldest read behind it, from the cache or not), not when the case was built (hardening A7). */
      readAt: oldestRead(withAliases) ?? this.now(),
      partial: presented.partial || missing.length > 0,
      gaps: [...presented.gaps, ...missing.map(g => ({ tag: "partial", text: g.module_text ?? g.text }))],
      cites: presented.cites,
      explain: presented.explain,
      claims: presented.claims,
      signals: presented.signals,
    };
  }

  private reading(presented: LivePresented): ModuleReading {
    return { payload: presented.payload, sources: presented.sources, readAt: this.now(), partial: true, gaps: presented.gaps, cites: [], explain: [] };
  }
}

/**
 * The holders past the largest `top` (the list is sorted, largest first), whose links and funding are
 * not read: an open gap of holders that says how many and how much of the supply they hold, so an
 * empty map is not read as a clean one (audit of 2026-11-17). Nothing when every holder was read.
 */
export function beyondTopHolders(holdings: CaseFacts["holdings"], supplyRaw: string, top: number, readAt: string): SourceRead[] {
  const rest = holdings.slice(top);
  if (rest.length === 0 || BigInt(supplyRaw) === 0n) return [];
  const raw = rest.reduce((sum, h) => sum + BigInt(h.raw), 0n);
  return [{
    module: "holders",
    what: T.holdersBeyond({ wallets: count(rest.length), pct: percent(shareValue(raw, supplyRaw)) }),
    outcome: "not_queried",
    detail: T.holdersBeyondDetail({ top }),
    source: SOURCE.rpc,
    read_at: readAt,
  }];
}

/** What a wallet should hold of a token by the transactions read: everything it received minus everything it sent. */
function tokenFlow(transactions: readonly TransactionFact[], wallet: string, mint: string): bigint {
  let flow = 0n;
  for (const tx of transactions) {
    for (const m of tx.moves) {
      if (m.asset !== mint) continue;
      if (m.to === wallet) flow += BigInt(m.raw);
      if (m.from === wallet) flow -= BigInt(m.raw);
    }
  }
  return flow;
}

/** Parts of facts joined: transactions and labels merged, holdings from the first part that has them. */
function joinParts(parts: readonly Part[]): Part {
  const transactions = new Map<string, TransactionFact>();
  const wallets: WalletFact[] = [];
  const holdings = parts.find(p => p.holdings.length > 0)?.holdings ?? [];
  for (const p of parts) for (const t of p.transactions) if (!transactions.has(t.signature)) transactions.set(t.signature, t);
  for (const p of parts) wallets.push(...p.wallets);
  const launches = new Map<string, LaunchFact>();
  for (const p of parts) for (const l of p.launches) launches.set(l.mint, l);
  const marketPath = parts.find(p => p.marketPath !== undefined)?.marketPath;
  const social = parts.find(p => p.social !== undefined)?.social;
  const links = parts.find(p => p.links !== undefined)?.links;
  const thirdParty = parts.find(p => p.thirdParty !== undefined)?.thirdParty;
  return {
    ...(social === undefined ? {} : { social }),
    ...(links === undefined ? {} : { links }),
    ...(thirdParty === undefined ? {} : { thirdParty }),
    transactions: [...transactions.values()],
    wallets,
    history_reads: parts.flatMap(p => p.history_reads),
    holdings,
    market: parts.flatMap(p => p.market),
    ...(marketPath === undefined ? {} : { marketPath }),
    launches: [...launches.values()],
    sourceReads: parts.flatMap(p => p.sourceReads),
  };
}

/**
 * Live analysis keeps what a module's facts were read for. The engine treats its facts as complete
 * where no history read says otherwise; a module that did not read the deployer's launches or the
 * trace cannot show findings or gaps about them, so findings and gaps of modules outside its scope,
 * the hops when the trace is outside it, and the social history (not live) are dropped instead of
 * shown.
 */
export function scopeToLive(analysis: CaseAnalysis, scope: readonly ModuleId[] = ["overview", "security", "holders"]): CaseAnalysis {
  const live = new Set<string>(scope);
  const gaps = analysis.gaps.filter(g => live.has(g.module));
  const kept = new Set(gaps.map(g => g.id));
  return {
    ...analysis,
    findings: analysis.findings.filter(f => live.has(f.module)).map(f => ({ ...f, gaps: f.gaps.filter(id => kept.has(id)) })),
    gaps,
    hops: live.has("funding") ? analysis.hops.map(h => (h.ends === undefined || kept.has(h.ends) ? h : (({ ends: _ends, ...rest }) => rest)(h))) : [],
    social: live.has("social") ? analysis.social : null,
  };
}

/** The oldest `read_at` in a module's facts: its data is as old as its oldest read. */
export function oldestRead(facts: unknown): Date | undefined {
  let oldest: string | undefined;
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (typeof node !== "object" || node === null) return;
    for (const [key, value] of Object.entries(node)) {
      if (key === "read_at" && typeof value === "string" && !Number.isNaN(Date.parse(value))) {
        if (oldest === undefined || value < oldest) oldest = value;
      } else walk(value);
    }
  };
  walk(facts);
  return oldest === undefined ? undefined : new Date(oldest);
}
