import { loadConfig, loadDotEnv } from "./config.js";
import { createHttpApp } from "./http/app.js";
import { createRuntime } from "./runtime.js";

/**
 * HTTP entry point (`pnpm dev`, `pnpm start`). With RUN_WORKERS=true (the default) it also runs
 * the module workers, which is all a laptop needs. In production run `node dist/worker.js` apart
 * and set RUN_WORKERS=false here.
 */
const config = (loadDotEnv(), loadConfig());
const runtime = await createRuntime(config);
if (config.runWorkers) runtime.startWorkers();
const app = await createHttpApp(runtime);
await app.listen(config.port, config.host);
runtime.log.info(`API listening on http://${config.host}:${config.port} (workers: ${config.runWorkers ? "in process" : "separate"})`);

const shutdown = async (): Promise<void> => {
  await app.close();
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
