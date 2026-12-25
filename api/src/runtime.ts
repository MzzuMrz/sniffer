import { join } from "node:path";
import { Redis } from "ioredis";
import { moduleIdSchema, type ModuleId } from "./contract/index.js";
import type { AppConfig } from "./config.js";
import { migrateDatabase, openDatabase, type Database } from "./db/client.js";
import { presentDemoCase } from "./demo/demo-case.js";
import { DemoModuleSource, type ModuleReading, type ModuleSource } from "./demo/demo-source.js";
import { loadWebFixture, type WebFixture } from "./demo/web-fixture.js";
import { ModuleQueues } from "./jobs/module-queues.js";
import { withThresholds } from "./engine/config.js";
import { ChainMarkets } from "./live/chain-markets.js";
import { FileTradeStore } from "./live/chain-trades.js";
import { SolPrices } from "./live/sol-price.js";
import { LIVE_DEFAULTS } from "./live/config.js";
import { MemoryStore } from "./store/memory-store.js";
import { RedisBudget, type BudgetLedger } from "./providers/budget.js";
import { TargetResolver } from "./watch/targets.js";
import { GoPlusClient } from "./providers/goplus.js";
import { TokenMetadataClient } from "./providers/token-metadata.js";
import { WaybackClient } from "./providers/wayback.js";
import { XClient } from "./providers/x.js";
import { LiveModuleSource } from "./live/live-source.js";
import { CoinGeckoClient } from "./providers/coingecko.js";
import { CoinGeckoMarkets } from "./providers/coingecko-markets.js";
import { DexScreenerClient } from "./providers/dexscreener.js";
import { HeliusClient } from "./providers/helius.js";
import { JupiterClient } from "./providers/jupiter.js";
import { ProviderHttp } from "./providers/http.js";
import { MemoryMeter, TeeMeter } from "./providers/meter.js";
import { DbMeter, DbRawStore, EvidenceStore } from "./store/live-store.js";
import type { PresentedCase } from "./presenters/index.js";
import { ModuleRunner, startModuleWorkers } from "./jobs/module-runner.js";
import { BuildStore } from "./store/build-store.js";
import { UserStore } from "./store/user-store.js";
import { StatusBus } from "./stream/status-bus.js";
import { AuthStore } from "./auth/store.js";
import { FixedWalletHistory, HeliusWalletHistory, type WalletHistory } from "./auth/wallet-history.js";
import { IpKeys } from "./queue/ip-key.js";
import { createLog, type Log } from "./observability/log.js";
import { createMetrics, type Metrics } from "./observability/metrics.js";
import { MetricsMeter } from "./observability/metrics-meter.js";
import { within } from "./observability/ops-server.js";
import { RedisRateGate } from "./providers/rate-gate.js";
import type { Connect, Resolve } from "./providers/safe-fetch.js";
import { AnalysisQueue, QueueDispatcher } from "./queue/analysis-queue.js";
import { isTerminal } from "./store/build-store.js";

/** A module that ended, one way or the other. */
const TERMINAL_STATUSES: readonly string[] = ["ready", "partial", "failed"];
import { Retention } from "./store/retention.js";
import { startStudyJob } from "./study/job.js";

export type { Log } from "./observability/log.js";

/**
 * Everything the HTTP app and the workers share: configuration, the demo source, Postgres, Redis,
 * the stores, the status bus and the queues. Built without Nest so the workers and the tests can
 * use it directly; the HTTP app receives it as providers.
 */
export type Runtime = {
  config: AppConfig;
  web: WebFixture;
  /** Live mode only: the case evidence store and the provider meter. */
  live:
    | {
        evidence: EvidenceStore;
        meter: DbMeter;
        memory: MemoryMeter;
        /** For the watch service: the metered provider layer, its clients and the live source (groups). */
        http: ProviderHttp;
        helius: HeliusClient;
        dex: DexScreenerClient;
        /** Off unless COINGECKO_ENABLED with its key (ADR 0037). */
        coingecko: CoinGeckoClient | undefined;
        wayback: WaybackClient | undefined;
        source: LiveModuleSource | undefined;
        apiKey: string;
        /** What builds and the day have spent (ADR 0018): the API checks the day's room before admitting a build (C29). */
        ledger: BudgetLedger;
      }
    | undefined;
  database: Database;
  builds: BuildStore;
  users: UserStore;
  bus: StatusBus;
  queues: ModuleQueues;
  source: ModuleSource;
  redis: Redis;
  /** Fails fast when Redis is down: provider turns, rate limits, readiness. */
  fastRedis: Redis;
  log: Log;
  metrics: Metrics;
  /** Sign-in with a wallet (ADR 0022). */
  auth: AuthStore;
  /** Anti-bot rule of the free week: when the wallet's first transaction landed (ADR 0022, 0035). */
  walletHistory: WalletHistory;
  /** The analysis queue (ADR 0023). */
  queue: AnalysisQueue;
  /** HMAC of client IPs, for the free analyses per connection (ADR 0035). */
  ipKeys: IpKeys;
  /** Purges old raw answers and expired sessions (hardening B16); the workers run it periodically. */
  retention: Retention;
  /** Starts the module workers in this process, and the periodic retention purge. */
  startWorkers(): { close(): Promise<void> };
  /** Starts the queue's dispatcher in this process (any number of processes may: one dispatches at a time). */
  startDispatcher(): QueueDispatcher;
  /** A pass of this process's dispatchers now (after an admission). */
  kickDispatchers(): void;
  /** Readiness: Postgres and Redis answer within 2 s each. Third parties are never asked. */
  ready(): Promise<{ ok: boolean; checks: Record<string, boolean> }>;
  close(): Promise<void>;
};

/** Every secret the configuration holds: redacted from logs and provider errors. */
export const secretsOf = (config: AppConfig): string[] =>
  [config.live.heliusApiKey, config.live.xBearerToken, config.live.coingecko?.apiKey, config.originSecret ?? undefined, config.watch.webhookAuth, passwordOf(config.databaseUrl), passwordOf(config.redisUrl)].filter(
    (secret): secret is string => secret !== undefined && secret !== "",
  );

function passwordOf(url: string): string | undefined {
  try {
    const password = decodeURIComponent(new URL(url).password);
    return password === "" ? undefined : password;
  } catch {
    return undefined;
  }
}

export async function createRuntime(
  config: AppConfig,
  options: { source?: ModuleSource; log?: Log; fetch?: typeof fetch; resolve?: Resolve; connect?: Connect; walletHistory?: WalletHistory; service?: string } = {},
): Promise<Runtime> {
  const log = options.log ?? createLog({ service: options.service ?? "api", format: config.logFormat, secrets: secretsOf(config) });
  const metrics = createMetrics();
  const web = loadWebFixture(config.webJsDir);
  const database = openDatabase(config.databaseUrl, error => log.error(`postgres: an idle connection failed and was dropped: ${error.message}`));
  const builds = new BuildStore(database.db);
  const users = new UserStore(database.db, web, new TargetResolver(database.db, config.dataMode === "demo"), config.dataMode === "demo");

  /* BullMQ needs `maxRetriesPerRequest: null` on connections that workers block on. */
  const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  /*
   * A second connection for what must fail fast when Redis is down (provider turns, rate limits,
   * readiness): BullMQ's connection waits forever by design, and a request must not.
   */
  const fastRedis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, enableOfflineQueue: false, connectTimeout: 2_000, lazyConnect: false });
  fastRedis.on("error", () => undefined);

  let source: ModuleSource;
  let live: Runtime["live"];
  if (config.dataMode === "live") {
    const apiKey = config.live.heliusApiKey;
    if (apiKey === undefined) throw new Error("live mode needs HELIUS_API_KEY");
    const evidence = new EvidenceStore(database.db);
    const meter = new DbMeter(database.db, message => log.error(message));
    const memory = new MemoryMeter(5_000);
    /* One counter per build, and one per UTC day, in Redis: every process that reads for a case shares them. */
    const ledger = new RedisBudget(redis, config.queuePrefix);
    const http = new ProviderHttp({
      fetch: options.fetch ?? fetch,
      ...(options.resolve === undefined ? {} : { resolve: options.resolve }),
      ...(options.connect === undefined ? {} : { connect: options.connect }),
      store: new DbRawStore(database.db),
      meter: new TeeMeter([meter, memory, new MetricsMeter(metrics)]),
      secrets: secretsOf(config),
      /* Turns per provider shared by every process through Redis (ADR 0024). */
      gate: new RedisRateGate(fastRedis, config.queuePrefix),
      onGateError: error => log.error(`provider turns: Redis did not answer, this process takes its own turns for 30 s: ${error instanceof Error ? error.message : String(error)}`),
      timeoutMs: config.live.providerTimeoutMs,
      retries: config.live.providerRetries,
      backoffMs: 300,
      maxBackoffMs: 3_000,
      rateLimits: { helius: config.live.heliusRps, dexscreener: 4, jupiter: 0.5, goplus: 1, wayback: 2, "token-metadata": 4, "x-api": 1, coingecko: config.live.coingecko?.rps ?? 8 },
      /* One counter per build in Redis: every process that runs the build's modules shares it. */
      budget: { ledger, credits: config.live.budgetCredits, dailyCredits: config.live.dailyCredits },
    });
    const ttl = { chain: config.live.cacheChainTtlMs, history: config.live.cacheChainTtlMs };
    const helius = new HeliusClient(http, apiKey, config.live.heliusRpcUrl, ttl);
    const dex = new DexScreenerClient(http, config.live.dexscreenerUrl, config.live.cacheMarketTtlMs);
    /* With its key, on only when COINGECKO_ENABLED (ADR 0037); its answers refresh within 24 h (its terms, 6.1.1). */
    const coingecko = config.live.coingecko === null ? undefined : new CoinGeckoClient(
      http, config.live.coingecko.url, config.live.coingecko.apiKey,
      Math.min(config.live.cacheChainTtlMs, config.retention.providerHours.coingecko * 3_600_000),
    );
    const chain = config.live.chainMarkets;
    const chainMarkets = chain === null ? undefined : new ChainMarkets({
      helius, sol: new SolPrices(helius, () => new Date()), now: () => new Date(), maxPages: chain.maxPages, maxAgeMs: chain.maxAgeMs,
      ...(chain.dir === null ? {} : { store: new FileTradeStore(join(chain.dir, "trades")) }),
    });
    const wayback = config.live.sources.socialArchive ? new WaybackClient(http, config.live.waybackUrl, config.live.cacheChainTtlMs, config.live.waybackTimeoutMs) : undefined;
    const liveSource =
      options.source === undefined
        ? new LiveModuleSource({
        helius,
        dex,
        /* Each off until its terms allow this use in writing (hardening B15): the module says it was not read. */
        ...(config.live.sources.jupiterHolders ? { jupiter: new JupiterClient(http, config.live.jupiterUrl, config.live.cacheChainTtlMs) } : {}),
        ...(config.live.sources.goplus ? { goplus: new GoPlusClient(http, config.live.goplusUrl, config.live.cacheChainTtlMs) } : {}),
        ...(wayback === undefined ? {} : { wayback }),
        /* CoinGecko when it is on, else the chain when that is (ADR 0045, 0046); neither: a gap. */
        ...(coingecko !== undefined ? { markets: new CoinGeckoMarkets(coingecko) } : chainMarkets === undefined ? {} : { markets: chainMarkets }),
        metadata: new TokenMetadataClient(http, config.live.ipfsGateways, config.live.cacheChainTtlMs),
        x: new XClient(
          http,
          config.live.xApiUrl,
          config.live.xBearerToken === undefined ? null : { token: config.live.xBearerToken, approved: config.live.xApiApproved && config.live.xApiApprovalRef !== null },
          config.live.cacheChainTtlMs,
        ),
        evidence,
        memory: new MemoryStore(database.db),
        config: { ...LIVE_DEFAULTS, topHolders: config.live.topHolders },
        engine: withThresholds({
          traceDepthBackward: { value: config.live.traceDepthBackward, source: "TRACE_DEPTH_BACKWARD (research/prd-answers.md, 9)" },
          traceDepthForward: { value: config.live.traceDepthForward, source: "TRACE_DEPTH_FORWARD (research/prd-answers.md, 9)" },
        }),
      })
        : undefined;
    if (options.source !== undefined) source = options.source;
    else if (liveSource !== undefined) source = liveSource;
    else throw new Error("live mode has no module source");
    live = { evidence, meter, memory, http, helius, dex, coingecko, wayback, source: liveSource, apiKey, ledger };
    if (config.migrateOnStart) await migrateDatabase(database.db);
  } else {
    /* Demo mode, unchanged: case 0142 from GRAIN's facts through the engine. */
    const demo = presentDemoCase(web.mint);
    source = options.source ?? new DemoModuleSource(demo);
    live = undefined;
    if (config.migrateOnStart) {
      await migrateDatabase(database.db);
      await builds.ensureDemoCase(web, demo.evidence, await readCachedBuild(demo));
    }
  }

  const bus = new StatusBus(redis, config.queuePrefix);
  const queues = new ModuleQueues(redis, config.queuePrefix);
  const workerSets: { close(): Promise<void> }[] = [];
  const dispatchers: QueueDispatcher[] = [];
  const auth = new AuthStore(database.db);
  const queue = new AnalysisQueue(database.db, config.queue);
  const ipKeys = new IpKeys(database.db);
  const retention = new Retention(database.db, config.retention, log);
  let retentionStarted = false;
  const walletHistory =
    options.walletHistory ?? (live === undefined ? new FixedWalletHistory(new Map(), null) : new HeliusWalletHistory(live.helius));
  metrics.registry.gauge({
    name: "threadline_queue_entries",
    help: "Analyses in the queue by state (waiting, building), and free analyses used.",
    read: async () => {
      const q = await queue.summary(new Date());
      return [
        { labels: { state: "waiting" }, value: q.waiting },
        { labels: { state: "building" }, value: q.building },
        { labels: { state: "free_used" }, value: q.free_used },
      ];
    },
  });

  const self: Runtime = {
    config,
    web,
    live,
    database,
    builds,
    users,
    bus,
    queues,
    source,
    redis,
    fastRedis,
    log,
    metrics,
    auth,
    walletHistory,
    queue,
    ipKeys,
    retention,
    async ready() {
      const [postgres, redisOk] = await Promise.all([
        within(2_000, () => database.pool.query("select 1")),
        within(2_000, () => fastRedis.ping()),
      ]);
      return { ok: postgres && redisOk, checks: { postgres, redis: redisOk } };
    },
    kickDispatchers() {
      for (const dispatcher of dispatchers) void dispatcher.kick();
    },
    startDispatcher() {
      const dispatcher = new QueueDispatcher(
        queue,
        {
          isDone: async buildId => isTerminal((await builds.status(buildId)).modules),
          abandon: async buildId => {
            const { modules } = await builds.status(buildId);
            for (const module of moduleIdSchema.options) {
              if (TERMINAL_STATUSES.includes(modules[module])) continue;
              await builds.recordGap(buildId, module, { tag: "build_timeout", text: "this module did not finish within the build's time limit (the process reading it stopped); reading the case again retries it" });
              await bus.publish(await builds.setStatus(buildId, module, "failed")).catch(() => undefined);
            }
            log.info("stale build closed", { build_id: buildId });
          },
          start: async build => {
            await queues.enqueueBuild(build, {}, Date.now());
            log.info("build started", { case_id: build.caseId, build_id: build.id });
          },
        },
        log,
        config.queue.tickMs,
      );
      dispatcher.start();
      dispatchers.push(dispatcher);
      return dispatcher;
    },
    startWorkers() {
      const runner = new ModuleRunner({
        builds,
        bus,
        source,
        buildMs: web.buildMs,
        timeScale: config.demoTimeScale,
        /* Live modules wait for real sources, not for the mock's latencies. */
        simulateLatency: config.dataMode === "demo",
        moduleTimeoutMs: config.dataMode === "live" ? config.live.moduleTimeoutMs : config.moduleTimeoutMs,
        log: (message, fields) => log.info(message, fields),
        onModuleDone: (job, status, ms) => metrics.moduleReady.observe({ module: job.module, status }, ms / 1000),
      });
      const workers = startModuleWorkers(runner, redis, config.queuePrefix);
      workerSets.push(workers);
      /* The survival study's hourly pass (ADR 0038), when on: BullMQ runs it in one process at a time. */
      const study = startStudyJob(self, redis, config.queuePrefix);
      if (study !== undefined) workerSets.push(study);
      if (!retentionStarted) {
        retentionStarted = true;
        retention.start();
      }
      return workers;
    },
    async close() {
      await Promise.all(dispatchers.map(d => d.stop()));
      await retention.stop();
      await Promise.all(workerSets.map(set => set.close()));
      await queues.close();
      await bus.close();
      redis.disconnect();
      fastRedis.disconnect();
      await database.close();
    },
  };
  return self;
}

/** The cached build of the demo case is what the demo source answers, read at `CACHED_READ`. */
async function readCachedBuild(demo: PresentedCase): Promise<Map<ModuleId, ModuleReading>> {
  const source = new DemoModuleSource(demo);
  const signal = new AbortController().signal;
  const readings = new Map<ModuleId, ModuleReading>();
  for (const module of moduleIdSchema.options) {
    readings.set(module, await source.read(module, { answerAt: 0, fault: undefined, signal }));
  }
  return readings;
}
