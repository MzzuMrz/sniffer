import { Redis } from "ioredis";
import { moduleIdSchema, type ModuleId } from "./contract/index.js";
import type { AppConfig } from "./config.js";
import { migrateDatabase, openDatabase, type Database } from "./db/client.js";
import { presentDemoCase } from "./demo/demo-case.js";
import { DemoModuleSource, type ModuleReading, type ModuleSource } from "./demo/demo-source.js";
import { loadWebFixture, type WebFixture } from "./demo/web-fixture.js";
import { ModuleQueues } from "./jobs/module-queues.js";
import { withThresholds } from "./engine/config.js";
import { LIVE_DEFAULTS } from "./live/config.js";
import { RedisBudget } from "./providers/budget.js";
import { TargetResolver } from "./watch/targets.js";
import { GoPlusClient } from "./providers/goplus.js";
import { TokenMetadataClient } from "./providers/token-metadata.js";
import { WaybackClient } from "./providers/wayback.js";
import { XClient } from "./providers/x.js";
import { LiveModuleSource } from "./live/live-source.js";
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

export type Log = { info(message: string): void; error(message: string): void };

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
        wayback: WaybackClient;
        source: LiveModuleSource | undefined;
        apiKey: string;
      }
    | undefined;
  database: Database;
  builds: BuildStore;
  users: UserStore;
  bus: StatusBus;
  queues: ModuleQueues;
  source: ModuleSource;
  redis: Redis;
  log: Log;
  /** Starts the module workers in this process. */
  startWorkers(): { close(): Promise<void> };
  close(): Promise<void>;
};

const consoleLog: Log = {
  info: message => console.log(`[threadline] ${message}`),
  error: message => console.error(`[threadline] ${message}`),
};

export async function createRuntime(
  config: AppConfig,
  options: { source?: ModuleSource; log?: Log; fetch?: typeof fetch } = {},
): Promise<Runtime> {
  const log = options.log ?? consoleLog;
  const web = loadWebFixture(config.webJsDir);
  const database = openDatabase(config.databaseUrl);
  const builds = new BuildStore(database.db);
  const users = new UserStore(database.db, web, new TargetResolver(database.db, config.dataMode === "demo"));

  /* BullMQ needs `maxRetriesPerRequest: null` on connections that workers block on. */
  const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: null });

  let source: ModuleSource;
  let live: Runtime["live"];
  if (config.dataMode === "live") {
    const apiKey = config.live.heliusApiKey;
    if (apiKey === undefined) throw new Error("live mode needs HELIUS_API_KEY");
    const evidence = new EvidenceStore(database.db);
    const meter = new DbMeter(database.db, message => log.error(message));
    const memory = new MemoryMeter();
    const http = new ProviderHttp({
      fetch: options.fetch ?? fetch,
      store: new DbRawStore(database.db),
      meter: new TeeMeter([meter, memory]),
      secrets: [apiKey, ...[config.live.xBearerToken, config.watch.webhookAuth].filter((secret): secret is string => secret !== undefined)],
      timeoutMs: config.live.providerTimeoutMs,
      retries: config.live.providerRetries,
      backoffMs: 300,
      maxBackoffMs: 3_000,
      rateLimits: { helius: config.live.heliusRps, dexscreener: 4, jupiter: 0.5, goplus: 1, wayback: 2, "token-metadata": 4, "x-api": 1 },
      /* One counter per build in Redis: every process that runs the build's modules shares it. */
      budget: { ledger: new RedisBudget(redis, config.queuePrefix), credits: config.live.budgetCredits },
    });
    const ttl = { chain: config.live.cacheChainTtlMs, history: config.live.cacheChainTtlMs };
    const helius = new HeliusClient(http, apiKey, config.live.heliusRpcUrl, ttl);
    const wayback = new WaybackClient(http, config.live.waybackUrl, config.live.cacheChainTtlMs, config.live.waybackTimeoutMs);
    const liveSource =
      options.source === undefined
        ? new LiveModuleSource({
        helius,
        dex: new DexScreenerClient(http, config.live.dexscreenerUrl, config.live.cacheMarketTtlMs),
        jupiter: new JupiterClient(http, config.live.jupiterUrl, config.live.cacheChainTtlMs),
        goplus: new GoPlusClient(http, config.live.goplusUrl, config.live.cacheChainTtlMs),
        wayback,
        metadata: new TokenMetadataClient(http, config.live.ipfsGateways, config.live.cacheChainTtlMs),
        x: new XClient(
          http,
          config.live.xApiUrl,
          config.live.xBearerToken === undefined ? null : { token: config.live.xBearerToken, approved: config.live.xApiApproved },
          config.live.cacheChainTtlMs,
        ),
        evidence,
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
    live = { evidence, meter, memory, http, helius, wayback, source: liveSource, apiKey };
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

  return {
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
    log,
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
        log: message => log.info(message),
      });
      const workers = startModuleWorkers(runner, redis, config.queuePrefix);
      workerSets.push(workers);
      return workers;
    },
    async close() {
      await Promise.all(workerSets.map(set => set.close()));
      await queues.close();
      await bus.close();
      redis.disconnect();
      await database.close();
    },
  };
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
