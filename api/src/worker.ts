import { loadConfig, loadDotEnv } from "./config.js";
import { startOpsServer } from "./observability/ops-server.js";
import { createRuntime } from "./runtime.js";

/** Worker entry point: runs the nine module queues, without the API. Probes and metrics on METRICS_PORT. */
const config = (loadDotEnv(), loadConfig());
const runtime = await createRuntime(config, { service: "worker" });
const workers = runtime.startWorkers();
const ops = await startOpsServer({ host: config.host, port: config.metricsPort, registry: runtime.metrics.registry, ready: () => runtime.ready() });
runtime.log.info("module workers running", { ops: ops.url, mode: config.dataMode });

const shutdown = async (): Promise<void> => {
  await ops.close();
  await workers.close();
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
