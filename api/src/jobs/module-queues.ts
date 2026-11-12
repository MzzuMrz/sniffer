import { Queue, type ConnectionOptions } from "bullmq";
import { z } from "zod";
import { moduleIdSchema, type ModuleId } from "../contract/index.js";
import { demoFaultSchema, type DemoFaults } from "../demo/demo-source.js";

/** What one module job carries. `enqueuedAt` anchors the demo latencies, as `createCase` does in the mock. */
export const moduleJobSchema = z.strictObject({
  buildId: z.string().min(1),
  caseId: z.string().min(1),
  module: moduleIdSchema,
  enqueuedAt: z.number().int().positive(),
  fault: demoFaultSchema.optional(),
});
export type ModuleJob = z.infer<typeof moduleJobSchema>;

/** One queue per module (ADR 0003): a slow module never waits behind another. */
export const queueName = (module: ModuleId): string => `module-${module}`;

export class ModuleQueues {
  private readonly queues: Map<ModuleId, Queue>;

  constructor(connection: ConnectionOptions, prefix: string) {
    this.queues = new Map(moduleIdSchema.options.map(id => [id, new Queue(queueName(id), { connection, prefix })]));
  }

  /** Queues the nine jobs of a build. Job ids make a repeated call a no-op. */
  async enqueueBuild(build: { id: string; caseId: string }, faults: DemoFaults, enqueuedAt: number): Promise<void> {
    await Promise.all(
      moduleIdSchema.options.map(module => {
        const fault = faults[module];
        const job: ModuleJob = {
          buildId: build.id,
          caseId: build.caseId,
          module,
          enqueuedAt,
          ...(fault === undefined ? {} : { fault }),
        };
        return this.queue(module).add(module, job, {
          jobId: `${build.id}-${module}`,
          attempts: 1,
          removeOnComplete: { age: 3600, count: 1000 },
          removeOnFail: { age: 24 * 3600 },
        });
      }),
    );
  }

  private queue(module: ModuleId): Queue {
    const queue = this.queues.get(module);
    if (queue === undefined) throw new Error(`no queue for ${module}`);
    return queue;
  }

  async close(): Promise<void> {
    await Promise.all([...this.queues.values()].map(queue => queue.close()));
  }
}
