import { loadConfig, loadDotEnv } from "./config.js";
import { createRuntime } from "./runtime.js";

/** Worker entry point: runs the nine module queues, without HTTP. */
const runtime = await createRuntime((loadDotEnv(), loadConfig()));
const workers = runtime.startWorkers();
runtime.log.info("module workers running");

const shutdown = async (): Promise<void> => {
  await workers.close();
  await runtime.close();
  process.exit(0);
};
process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
