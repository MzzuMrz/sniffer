import Fastify from "fastify";
import type { Registry } from "./metrics.js";

export type Readiness = () => Promise<{ ok: boolean; checks: Record<string, boolean> }>;

/**
 * Each process's operations server (ADR 0025): liveness (`/health`: the process answers, nothing
 * else is asked), readiness (`/ready`: Postgres and Redis answer) and metrics. Never exposed by the
 * public route.
 */
export async function startOpsServer(options: { host: string; port: number; registry: Registry; ready: Readiness }): Promise<{ close(): Promise<void>; url: string }> {
  const app = Fastify({ logger: false });
  app.get("/health", async () => ({ ok: true }));
  app.get("/ready", async (_request, reply) => {
    const state = await options.ready();
    return reply.code(state.ok ? 200 : 503).send(state);
  });
  app.get("/metrics", async (_request, reply) => reply.header("content-type", "text/plain; version=0.0.4").send(await options.registry.render()));
  const url = await app.listen({ host: options.host, port: options.port });
  return { close: () => app.close(), url };
}

/** Resolves false when `check` does not answer within `ms`. */
export async function within(ms: number, check: () => Promise<unknown>): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      check().then(() => true),
      new Promise<boolean>(resolve => {
        timer = setTimeout(() => resolve(false), ms);
      }),
    ]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}
