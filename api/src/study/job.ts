import { Queue, Worker } from "bullmq";
import type { Redis } from "ioredis";
import { LIVE_DEFAULTS } from "../live/config.js";
import type { Runtime } from "../runtime.js";
import { StudyStore } from "./store.js";
import { StudyRunner } from "./run.js";

/*
 * The survival study runs as a repeatable BullMQ job (ADR 0038): one pass an hour, one process at a
 * time whatever the number of workers, and never two passes at once.
 */

const QUEUE = "launch-study";
const EVERY_MS = 3_600_000;

/** The study's runner for this runtime; undefined when the study is off or the process is not live. */
export function studyRunnerOf(runtime: Runtime): StudyRunner | undefined {
  const study = runtime.config.study;
  const live = runtime.live;
  if (study === null || live === undefined || live.coingecko === undefined) return undefined;
  return new StudyRunner({
    store: new StudyStore(runtime.database.db),
    helius: live.helius,
    dex: live.dex,
    coingecko: live.coingecko,
    now: () => new Date(),
    log: message => runtime.log.info(message),
    config: study,
    activeVolumePct: LIVE_DEFAULTS.launchActiveVolumePct,
  });
}

export function startStudyJob(runtime: Runtime, connection: Redis, prefix: string): { close(): Promise<void> } | undefined {
  const runner = studyRunnerOf(runtime);
  if (runner === undefined) return undefined;
  const queue = new Queue(QUEUE, { connection, prefix });
  void queue
    .upsertJobScheduler("study-pass", { every: EVERY_MS, immediately: true }, { name: "pass", data: {}, opts: { removeOnComplete: 24, removeOnFail: 48 } })
    .catch((error: unknown) => runtime.log.error(`study: could not schedule its pass: ${error instanceof Error ? error.message : String(error)}`));
  const worker = new Worker(
    QUEUE,
    async () => {
      const reports = await runner.pass();
      runtime.log.info("study: pass done", { reports: JSON.stringify(reports) });
      return reports;
    },
    { connection, prefix, concurrency: 1, lockDuration: 30 * 60_000 },
  );
  worker.on("failed", (_job, error) => runtime.log.error(`study: the pass failed: ${error.message}`));
  return {
    async close() {
      await worker.close();
      await queue.close();
    },
  };
}
