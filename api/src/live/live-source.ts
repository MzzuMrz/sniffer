import { z } from "zod";
import type { ModuleId } from "../contract/index.js";
import type { CaseAnalysis } from "../domain/analysis.js";
import { caseFactsSchema, type CaseFacts, type LabelFact, type MarketReading, type SourceRead, type TransactionFact, type WalletFact } from "../domain/facts.js";
import { sleepUntil, SourceUnavailableError, type ModuleReading, type ModuleSource, type ReadRequest } from "../demo/demo-source.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentModule } from "../presenters/index.js";
import { LIVE_MODULES, presentNotLive, presentUnavailable, type LivePresented } from "../presenters/live.js";
import type { DexScreenerClient } from "../providers/dexscreener.js";
import type { HeliusClient } from "../providers/helius.js";
import type { JupiterClient } from "../providers/jupiter.js";
import type { EvidenceStore } from "../store/live-store.js";
import { template } from "../text/templates.js";
import {
  failedRead,
  readHolderCount,
  readHolders,
  readMarket,
  readOwnerLabels,
  readToken,
  readWalletActivity,
  SOURCE,
  type HoldersRead,
  type ReadContext,
  type TokenRead,
} from "./readers.js";

/** How much of each case live mode reads. Each number is a cost/coverage trade-off (ADR 0017). */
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
};

export type LiveDeps = {
  helius: HeliusClient;
  dex: DexScreenerClient;
  jupiter: JupiterClient;
  evidence: EvidenceStore;
  config: LiveConfig;
  now?: () => Date;
};

const T = {
  notPump: template(
    "live.reason.not_pump",
    () => "Not a pump.fun coin: this mint has no pump.fun bonding curve. Phase 1 reads pump.fun coins only.",
    [{}],
  ),
  notFound: template("live.reason.not_found", () => "No token mint exists at this address.", [{}]),
  unavailable: template(
    "live.reason.unavailable",
    (p: { detail: string }) => `The token could not be read (${p.detail}). The next refresh retries it.`,
    [{ detail: "helius getMultipleAccounts: timeout: no answer within 8000 ms" }],
  ),
  holdersCut: template(
    "live.holders.cut",
    (p: { pages: number }) => `the holder list stops after ${p.pages} pages of 10,000 token accounts`,
    [{ pages: 20 }],
  ),
};

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * Live mode (DATA_MODE=live): overview, security and holders read real sources through the metered
 * providers, the engine of stage 4 derives what they show, and the presenters put it in contract
 * shape. The other six modules answer partial with "module not live yet", never GRAIN's data. A
 * provider that fails leaves its module partial with the gap the engine writes for it (rule 4).
 */
export class LiveModuleSource implements ModuleSource {
  private readonly now: () => Date;

  constructor(private readonly deps: LiveDeps) {
    this.now = deps.now ?? (() => new Date());
  }

  async read(module: ModuleId, request: ReadRequest): Promise<ModuleReading> {
    if (request.fault === "timeout") await sleepUntil(Number.POSITIVE_INFINITY, request.signal);
    if (request.fault === "failed") throw new SourceUnavailableError(`forced fault: the source of ${module} failed (x-demo-fault)`);
    const build = request.build;
    if (build === undefined) throw new Error(`live source: no build for ${module}`);
    if (!LIVE_MODULES.includes(module)) return this.reading(presentNotLive(module));

    const r: ReadContext = {
      helius: this.deps.helius,
      dex: this.deps.dex,
      jupiter: this.deps.jupiter,
      ctx: { caseId: build.caseId, buildId: build.id, module, ...(build.refresh === true ? { fresh: true } : {}) },
      signal: request.signal,
      now: this.now,
      raws: new Map(),
    };
    const token = await readToken(r, build.mint, module);
    if (!token.ok) {
      const market = module === "overview" ? await readMarket(r, build.mint, module) : { readings: [] };
      const reason = token.reason === "not_pump" ? T.notPump({}) : token.reason === "not_found" ? T.notFound({}) : T.unavailable({ detail: token.detail });
      return this.reading(presentUnavailable(module, { mint: build.mint, reason, market: market.readings }));
    }

    const facts = await this.gather(module, r, token, build.caseId, build);
    const parsed = caseFactsSchema.safeParse(facts);
    if (!parsed.success) throw new Error(`live facts of ${module} are invalid: ${z.prettifyError(parsed.error)}`);
    const reading = await this.analyzeAndPresent(module, build.caseId, parsed.data, r);
    return reading;
  }

  /** The facts one module needs. Shared reads (token, holder list, market) come from the cache. */
  /**
   * One holder scan per build, shared by security and holders: Helius pagination keys change from
   * one request to the next, so two modules scanning at once would each read every page.
   */
  private readonly scans = new Map<string, Promise<HoldersRead>>();

  private scan(r: ReadContext, token: CaseFacts["token"], build: { id: string }): Promise<HoldersRead> {
    const key = `${build.id}:${token.mint}`;
    let running = this.scans.get(key);
    if (running === undefined) {
      running = readHolders(r, token.mint, token.token_program, this.deps.config.maxHolderPages);
      this.scans.set(key, running);
      /* Kept while the build's modules run, then dropped; a rejected scan is not kept. */
      const forget = () => setTimeout(() => this.scans.delete(key), 120_000).unref();
      running.then(forget, () => this.scans.delete(key));
    }
    return running;
  }

  private async gather(
    module: ModuleId,
    r: ReadContext,
    token: Extract<TokenRead, { ok: true }>,
    caseId: string,
    build: { id: string },
  ): Promise<CaseFacts> {
    const sourceReads: SourceRead[] = [...token.sourceReads];
    const market: MarketReading[] = [];
    const wallets = new Map<string, WalletFact>(token.wallets.map(w => [w.address, w]));
    const transactions = new Map<string, TransactionFact>(token.transactions.map(t => [t.signature, t]));
    let holdings: CaseFacts["holdings"] = [];

    const marketRead = module === "holders" ? { readings: [], sourceReads: [] } : await readMarket(r, token.token.mint, module);
    market.push(...marketRead.readings);
    sourceReads.push(...marketRead.sourceReads);

    if (module === "overview") {
      /* The overview cannot wait for a full holder scan: its count is Jupiter's, cited as such. */
      const count = await readHolderCount(r, token.token.mint, module);
      market.push(...count.readings);
      sourceReads.push(...count.sourceReads);
    } else {
      try {
        const holders = await this.scan(r, token.token, build);
        holdings = holders.holdings;
        market.push({ field: "holder_count", value: String(holders.count), source: SOURCE.rpc, read_at: holders.readAt });
        if (!holders.complete) {
          sourceReads.push({ module, what: "the holder list", outcome: "error", detail: T.holdersCut({ pages: holders.pages }), source: SOURCE.rpc, read_at: holders.readAt });
        }
      } catch (error) {
        sourceReads.push(failedRead(r, module, "the holder list", error));
      }
    }

    if (module === "holders" && holdings.length > 0) {
      const readAt = holdings[0]?.read_at ?? iso(this.now());
      const top = holdings.slice(0, this.deps.config.topHolders).map(h => h.owner).filter(owner => !wallets.has(owner));
      const owners = await readOwnerLabels(r, top, readAt);
      for (const w of owners.wallets) wallets.set(w.address, w);
      sourceReads.push(...owners.sourceReads);
      const isKnown = (address: string) => (wallets.get(address)?.labels.length ?? 0) > 0;
      const caseTop = top.filter(owner => !isKnown(owner));
      const activity = await readWalletActivity(r, [...new Set([...caseTop, token.token.creator])], token.token.mint, isKnown, this.deps.config, {
        address: token.token.creator,
        createdAt: token.token.created_at,
      });
      for (const t of activity.transactions) if (!transactions.has(t.signature)) transactions.set(t.signature, t);
      sourceReads.push(...activity.sourceReads);
      const busy = await this.highActivity(r, [...transactions.values()], new Set(holdings.map(h => h.owner)), token.token, isKnown);
      for (const w of busy.wallets) wallets.set(w.address, w);
      sourceReads.push(...busy.sourceReads);
    }

    const prior = await this.deps.evidence.aliases(caseId);
    return {
      case_id: caseId,
      cutoff: iso(this.now()),
      token: token.token,
      wallets: [...wallets.values()],
      transactions: [...transactions.values()].sort((a, b) => a.at.localeCompare(b.at)),
      inflow_summaries: [],
      holdings,
      account_reads: token.accountReads,
      source_reads: sourceReads,
      market,
      scores: [],
      launches: [],
      social: null,
      snapshots: [],
      offchain_claims: [],
      aliases: prior,
    };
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
   * again with every alias known, and the module is presented from that analysis.
   */
  private async analyzeAndPresent(module: ModuleId, caseId: string, facts: CaseFacts, r: ReadContext): Promise<ModuleReading> {
    const first = scopeToLive(analyzeCase(facts));
    const priorKeys = new Set(facts.aliases.map(a => a.key));
    const fresh = first.evidence
      .filter(e => !priorKeys.has(e.key))
      .map(e => ({ key: e.key, series: e.kind === "social" ? ("S" as const) : ("E" as const) }));
    const aliases = fresh.length === 0 ? facts.aliases : await this.deps.evidence.reserve(caseId, fresh);
    const withAliases: CaseFacts = { ...facts, aliases };
    const analysis = scopeToLive(analyzeCase(withAliases));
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
    await this.deps.evidence.save(caseId, evidence, raws);
    return {
      payload: presented.payload,
      sources: presented.sources,
      readAt: this.now(),
      partial: presented.partial,
      gaps: presented.gaps,
      cites: presented.cites,
      explain: presented.explain,
    };
  }

  private reading(presented: LivePresented): ModuleReading {
    return { payload: presented.payload, sources: presented.sources, readAt: this.now(), partial: true, gaps: presented.gaps, cites: [], explain: [] };
  }
}

/**
 * Live analysis keeps what the live modules read. The engine treats its facts as complete; in phase
 * 1 they are not (no launches, no social, the deployer's history only as far as holders reads it),
 * so findings and gaps of modules that are not live yet, and the funding trace, are dropped instead
 * of shown: "never received SOL" would be a conclusion from facts nobody read.
 */
export function scopeToLive(analysis: CaseAnalysis): CaseAnalysis {
  const live = new Set<string>(LIVE_MODULES);
  const gaps = analysis.gaps.filter(g => live.has(g.module));
  const kept = new Set(gaps.map(g => g.id));
  return {
    ...analysis,
    findings: analysis.findings.filter(f => live.has(f.module)).map(f => ({ ...f, gaps: f.gaps.filter(id => kept.has(id)) })),
    gaps,
    hops: [],
    social: null,
  };
}
