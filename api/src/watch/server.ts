import Fastify, { type FastifyInstance } from "fastify";
import type { WatchService } from "./service.js";

/**
 * The watch service's own HTTP server: where Helius delivers webhooks, and a health check. It is
 * not the API: it answers nothing about cases and only acknowledges deliveries (Helius waits one
 * second for a 200).
 */
export async function watchServer(service: WatchService, options: { host: string; port: number }): Promise<{ app: FastifyInstance; url: string }> {
  const app = Fastify({ bodyLimit: 10 * 1024 * 1024, logger: false });
  app.get("/health", async () => ({ ok: true }));
  app.post("/webhooks/helius", async (request, reply) => {
    const header = request.headers.authorization;
    const result = await service.receive(request.body, typeof header === "string" ? header : undefined);
    return reply.code(result.status).send({ ok: result.status === 200, accepted: result.accepted, repeated: result.repeated });
  });
  const address = await app.listen({ host: options.host, port: options.port });
  return { app, url: address.replace("[::1]", "127.0.0.1").replace("0.0.0.0", "127.0.0.1") };
}
