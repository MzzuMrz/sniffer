import { loadConfig, loadDotEnv } from "./config.js";
import { createHttpApp } from "./http/app.js";
import { startOpsServer } from "./observability/ops-server.js";
import { createRuntime } from "./runtime.js";

/**
 * HTTP entry point (`pnpm dev`, `pnpm start`). With RUN_WORKERS=true (the default) it also runs
 * the module workers, which is all a laptop needs. In production run `node dist/worker.js` apart
 * and set RUN_WORKERS=false here. Live mode runs the queue's dispatcher here (every replica may:
 * one dispatches at a time). Metrics and probes also answer on METRICS_PORT (never routed).
 */
const config = (loadDotEnv(), loadConfig());
const runtime = await createRuntime(config, { service: "api" });
if (config.runWorkers) runtime.startWorkers();
if (config.dataMode === "live") runtime.startDispatcher();
const app = await createHttpApp(runtime);
await app.listen(config.port, config.host);
const ops = await startOpsServer({ host: config.host, port: config.metricsPort, registry: runtime.metrics.registry, ready: () => runtime.ready() });
runtime.log.info("API listening", { url: `http://${config.host}:${config.port}`, ops: ops.url, workers: config.runWorkers ? "in process" : "separate", mode: config.dataMode });

const shutdown = async (): Promise<void> => {
  await app.close();
  await ops.close();
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
