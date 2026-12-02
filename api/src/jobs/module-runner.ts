import { Worker, type ConnectionOptions } from "bullmq";
import { z } from "zod";
import { moduleIdSchema, modules as moduleSchemas, type ModuleId, type ModuleStatus } from "../contract/index.js";
import { SourceUnavailableError, sleepUntil, type ModuleGap, type ModuleSource } from "../demo/demo-source.js";
import type { BuildStore } from "../store/build-store.js";
import type { StatusBus } from "../stream/status-bus.js";
import type { LogFields } from "../observability/log.js";
import { moduleJobSchema, queueName, type ModuleJob } from "./module-queues.js";

export type RunnerDeps = {
  builds: BuildStore;
  bus: StatusBus;
  source: ModuleSource;
  /** Mock latency per module, in ms, before scaling. */
  buildMs: Record<ModuleId, number>;
  timeScale: number;
  /** Demo: wait the mock's latencies. Live: start each module at once. */
  simulateLatency?: boolean;
  moduleTimeoutMs: number;
  log: (message: string, fields?: LogFields) => void;
  /** A module ended: its status and the time since its jobs were queued (the metric of time to ready). */
  onModuleDone?: (job: ModuleJob, status: ModuleStatus, ms: number) => void;
};

/** Mock timings (mock-api.js, createCase): building at 120 + 35% of BUILD_MS, done at 120 + BUILD_MS. */
const START_MS = 120;
const BUILDING_SHARE = 0.35;

class ModuleTimeoutError extends Error {}

/**
 * Runs one module of one build: queued -> building -> ready | partial | failed. Every change is
 * written to Postgres first and then published. A source that fails or never answers ends this
 * module `failed` with a persisted gap; it never touches the other modules (rule 4).
 */
export class ModuleRunner {
  constructor(private readonly deps: RunnerDeps) {}

  async run(job: ModuleJob): Promise<ModuleStatus> {
    const { builds, source, timeScale, moduleTimeoutMs } = this.deps;
    const simulate = this.deps.simulateLatency !== false;
    const latency = simulate ? this.deps.buildMs[job.module] : 0;
    if (simulate) await sleepUntil(job.enqueuedAt + (START_MS + BUILDING_SHARE * latency) / timeScale);
    /* Closed before it started (the queue's time limit): nothing to read, the module keeps how it ended. */
    const started = await this.move(job, "building");
    if (started !== "building") return started;

    const controller = new AbortController();
    const deadline = setTimeout(
      () => controller.abort(new ModuleTimeoutError(`no answer within ${moduleTimeoutMs} ms`)),
      moduleTimeoutMs,
    );
    try {
      const build = await builds.findBuild(job.buildId);
      const reading = await source.read(job.module, {
        answerAt: job.enqueuedAt + (START_MS + latency) / timeScale,
        fault: job.fault,
        signal: controller.signal,
        ...(build === undefined ? {} : { build: { id: build.id, caseId: build.caseId, mint: build.input, refresh: build.refresh } }),
      });
      const checked = moduleSchemas[job.module].payload.safeParse(reading.payload);
      if (!checked.success) {
        return await this.fail(job, {
          tag: "contract",
          text: `the source answered a ${job.module} payload outside the contract: ${z.prettifyError(checked.error)}`,
        });
      }
      await builds.recordResult(job.buildId, job.module, reading);
      return await this.move(job, reading.partial ? "partial" : "ready");
    } catch (error) {
      if (error instanceof ModuleTimeoutError) {
        return await this.fail(job, { tag: "source_unavailable", text: `the source of ${job.module} timed out: ${error.message}` });
      }
      if (error instanceof SourceUnavailableError) return await this.fail(job, { tag: error.tag, text: error.message });
      /* Our own fault (database, bug): still close the module, then let BullMQ record the job as failed. */
      const text = error instanceof Error ? error.message : String(error);
      await this.fail(job, { tag: "module_error", text: `building ${job.module} failed: ${text}` }).catch(() => undefined);
      throw error;
    } finally {
      clearTimeout(deadline);
    }
  }

  private async fail(job: ModuleJob, gap: ModuleGap): Promise<ModuleStatus> {
    this.deps.log(`module failed: ${gap.text}`, { case_id: job.caseId, build_id: job.buildId, module: job.module, gap: gap.tag });
    await this.deps.builds.recordGap(job.buildId, job.module, gap);
    return this.move(job, "failed");
  }

  /** Moves the module and says where it is: how it already ended, if the build was closed meanwhile. */
  private async move(job: ModuleJob, status: ModuleStatus): Promise<ModuleStatus> {
    const change = await this.deps.builds.setStatus(job.buildId, job.module, status);
    const now = change.modules[job.module];
    if (now !== status) return now;
    await this.deps.bus.publish(change);
    if (status === "ready" || status === "partial" || status === "failed") {
      const ms = Date.now() - job.enqueuedAt;
      this.deps.onModuleDone?.(job, status, ms);
      this.deps.log("module done", { case_id: job.caseId, build_id: job.buildId, module: job.module, status, ms });
    }
    return status;
  }
}

/** One worker per module queue. Concurrency is per module, so builds of different cases overlap. */
export function startModuleWorkers(
  runner: ModuleRunner,
  connection: ConnectionOptions,
  prefix: string,
): { close(): Promise<void> } {
  const workers = moduleIdSchema.options.map(
    module =>
      new Worker(queueName(module), async job => runner.run(moduleJobSchema.parse(job.data)), {
        connection,
        prefix,
        concurrency: 25,
      }),
  );
  return { close: async () => void (await Promise.all(workers.map(worker => worker.close()))) };
}
