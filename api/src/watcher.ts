import { loadConfig, loadDotEnv } from "./config.js";
import { ENGINE_CONFIG } from "./engine/config.js";
import { startOpsServer } from "./observability/ops-server.js";
import { createRuntime } from "./runtime.js";
import { watchServer } from "./watch/server.js";
import { WatchService } from "./watch/service.js";
import { WatchStore } from "./watch/store.js";

/**
 * Watch service entry point (ADR 0021): a process apart from the API and the module workers. It
 * receives Helius webhooks on its own port and runs the periodic jobs; it only writes alerts (and
 * its own bookkeeping). Needs WATCH_WEBHOOK_AUTH; without WATCH_PUBLIC_URL it registers no webhook.
 */
const config = (loadDotEnv(), loadConfig({ ...process.env, RUN_WORKERS: "false", MIGRATE_ON_START: process.env["MIGRATE_ON_START"] ?? "true" }));
if (config.watch.webhookAuth === undefined) throw new Error("the watch service needs WATCH_WEBHOOK_AUTH (16+ characters): Helius sends it back with every webhook");
const runtime = await createRuntime(config, { service: "watcher" });
const live = runtime.live;
const service = new WatchService({
  store: new WatchStore(runtime.database.db),
  config: {
    webhookAuth: config.watch.webhookAuth,
    publicUrl: config.watch.publicUrl,
    socialIntervalMs: config.watch.socialIntervalMs,
    clusterIntervalMs: config.watch.clusterIntervalMs,
    syncIntervalMs: config.watch.syncIntervalMs,
    /* The engine's minimum for a funding (ADR 0008): below it, a transfer is dust, not a funding. */
    minFundingLamports: ENGINE_CONFIG.minFundingLamports.value,
    postReads: 3,
  },
  ...(live === undefined
    ? {}
    : {
        helius: live.helius,
        ...(live.wayback === undefined ? {} : { wayback: live.wayback }),
        webhooks: { http: live.http, apiUrl: config.watch.heliusApiUrl, apiKey: live.apiKey },
        ...(live.source === undefined ? {} : { groups: (mint: string) => live.source?.readGroups(mint) ?? Promise.resolve(null) }),
      }),
  log: runtime.log,
  onAlert: msFromEvent => runtime.metrics.alertLatency.observe({}, msFromEvent / 1000),
});
const server = await watchServer(service, { host: config.host, port: config.watch.port });
service.start();
const ops = await startOpsServer({ host: config.host, port: config.metricsPort, registry: runtime.metrics.registry, ready: () => runtime.ready() });
runtime.log.info(`watch service listening on ${server.url} (webhooks at /webhooks/helius)${config.watch.publicUrl === undefined ? "; WATCH_PUBLIC_URL not set, no webhook is registered" : ""}`, { ops: ops.url });

const shutdown = async (): Promise<void> => {
  await server.app.close();
  await ops.close();
  await service.stop();
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
