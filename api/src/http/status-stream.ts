import type { FastifyReply, FastifyRequest } from "fastify";
import { statusEventSchema, type ModuleStatusMap } from "../contract/index.js";
import type { Runtime } from "../runtime.js";
import { isTerminal } from "../store/build-store.js";
import type { ApiService } from "./api-service.js";
import { fail, messages } from "./envelope.js";
import { sessionOf } from "./session.js";

const RETRY_MS = 2000;
const KEEP_ALIVE_MS = 15_000;

/**
 * GET /cases/{id}/events (ADR 0006). Replays every status change of the build the client has not
 * seen (all of them on a first connection, as `onStatus` gets them in the mock), then one `status`
 * event per new change, then `done` when every module is ready, partial or failed, and closes. Each event carries
 * `{ case_id, modules }`, the payload of `onStatus` in the mock, and the build's sequence number as
 * its id: on reconnection, `Last-Event-ID` skips what the client already has.
 */
export async function streamBuildStatus(
  req: FastifyRequest,
  reply: FastifyReply,
  runtime: Runtime,
  api: ApiService,
  id: string,
): Promise<void> {
  const found = await api.currentBuild(sessionOf(req), id);
  if (found === undefined) {
    const answer = fail("getCase", `GET /cases/${id}/events`, "not_found", messages.noCase(id));
    await reply.code(answer.status).send(answer.body);
    return;
  }
  const { build } = found;
  const lastEventHeader = req.headers["last-event-id"];
  const lastEventId = typeof lastEventHeader === "string" && /^\d+$/.test(lastEventHeader) ? Number(lastEventHeader) : undefined;

  reply.hijack();
  const raw = reply.raw;
  const headers: Record<string, string | number | string[]> = {};
  for (const [name, value] of Object.entries(reply.getHeaders())) if (value !== undefined) headers[name] = value;
  raw.writeHead(200, {
    ...headers,
    "content-type": "text/event-stream; charset=utf-8",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  });
  raw.write(`retry: ${RETRY_MS}\n\n`);

  let lastSent = lastEventId ?? -1;
  let closed = false;
  const subscription: { stop?: () => Promise<void> } = {};
  const keepAlive = setInterval(() => raw.write(": keep-alive\n\n"), KEEP_ALIVE_MS);

  const close = (): void => {
    if (closed) return;
    closed = true;
    clearInterval(keepAlive);
    void subscription.stop?.();
    raw.end();
  };
  raw.on("close", close);

  const write = (event: "status" | "done", seq: number, modules: ModuleStatusMap): void => {
    const payload = statusEventSchema.safeParse({ case_id: build.caseId, modules });
    if (!payload.success) {
      runtime.log.error(`contract violation in the status stream of build ${build.id}; event not sent`);
      return;
    }
    raw.write(`id: ${seq}\nevent: ${event}\ndata: ${JSON.stringify(payload.data)}\n\n`);
  };

  const deliver = (seq: number, modules: ModuleStatusMap): void => {
    if (closed || seq <= lastSent) return;
    lastSent = seq;
    write("status", seq, modules);
    if (isTerminal(modules)) {
      write("done", seq, modules);
      close();
    }
  };

  /*
   * Subscribe before reading, so no change between the read and the subscription is lost; and hold
   * the live changes until the replay is written, so a live change never jumps ahead of an older one
   * still being read (seen under load: seq 2 arrived live before the replay of seq 1, which was then
   * dropped as already seen).
   */
  let replaying = true;
  const held: { seq: number; modules: ModuleStatusMap }[] = [];
  const stop = await runtime.bus.subscribe(build.id, change => {
    if (replaying) held.push({ seq: change.seq, modules: change.modules });
    else deliver(change.seq, change.modules);
  });
  if (closed) {
    await stop();
    return;
  }
  subscription.stop = stop;
  /* Replay what the client has not seen (everything, on a first connection), then go live. */
  for (const event of await runtime.builds.eventsAfter(build.id, lastSent)) deliver(event.seq, event.modules);
  replaying = false;
  for (const change of held.sort((a, b) => a.seq - b.seq)) deliver(change.seq, change.modules);
  const current = await runtime.builds.status(build.id);
  if (current.seq > lastSent) {
    deliver(current.seq, current.modules);
  } else if (!closed && isTerminal(current.modules)) {
    write("done", current.seq, current.modules);
    close();
  }
}
