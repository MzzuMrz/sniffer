import { Redis } from "ioredis";
import { moduleIdSchema, type ModuleId } from "./contract/index.js";
import type { AppConfig } from "./config.js";
import { migrateDatabase, openDatabase, type Database } from "./db/client.js";
import { presentDemoCase } from "./demo/demo-case.js";
import { DemoModuleSource, type ModuleReading, type ModuleSource } from "./demo/demo-source.js";
import { loadWebFixture, type WebFixture } from "./demo/web-fixture.js";
import { ModuleQueues } from "./jobs/module-queues.js";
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
  options: { source?: ModuleSource; log?: Log } = {},
): Promise<Runtime> {
  const log = options.log ?? consoleLog;
  const web = loadWebFixture(config.webJsDir);
  const demo = presentDemoCase(web.mint);
  const source = options.source ?? new DemoModuleSource(demo);
  const database = openDatabase(config.databaseUrl);
  const builds = new BuildStore(database.db);
  const users = new UserStore(database.db, web);

  if (config.migrateOnStart) {
    await migrateDatabase(database.db);
    await builds.ensureDemoCase(web, demo.evidence, await readCachedBuild(demo));
  }

  /* BullMQ needs `maxRetriesPerRequest: null` on connections that workers block on. */
  const redis = new Redis(config.redisUrl, { maxRetriesPerRequest: null });
  const bus = new StatusBus(redis, config.queuePrefix);
  const queues = new ModuleQueues(redis, config.queuePrefix);
  const workerSets: { close(): Promise<void> }[] = [];

  return {
    config,
    web,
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
        moduleTimeoutMs: config.moduleTimeoutMs,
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
