import type { FastifyReply, FastifyRequest } from "fastify";
import type { Redis } from "ioredis";
import type { Log } from "../observability/log.js";
import type { Metrics } from "../observability/metrics.js";
import { earlyError, messages } from "./envelope.js";
import { principalOf, SESSIONLESS } from "./session.js";

/*
 * Rate limits of the API (ADR 0024, PRD "Rate limit público: por usuario y por IP"): fixed windows
 * of one minute counted in Redis, so every replica shares them. A request past a limit gets 429
 * with the envelope (`rate_limited`) and Retry-After. If Redis does not answer, requests pass (the
 * limits protect cost; refusing everyone would be worse) and the log says so.
 */

export type LimitConfig = { ipPerMin: number; userPerMin: number; newCasePerMin: number; authPerMin: number };

const WINDOW_MS = 60_000;

const COUNT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return {n, redis.call('PTTL', KEYS[1])}
`;

export class RateLimiter {
  private warned = 0;

  constructor(
    private readonly redis: Redis,
    private readonly prefix: string,
    private readonly log: Log,
  ) {}

  /** Counts one hit of `scope:id`; the wait in ms when it is past `limit`, else 0. */
  async hit(scope: string, id: string, limit: number): Promise<number> {
    const window = Math.floor(Date.now() / WINDOW_MS);
    try {
      const answer = (await this.redis.eval(COUNT, 1, `${this.prefix}:rl:${scope}:${id}:${window}`, String(WINDOW_MS))) as [number, number];
      const [n, ttl] = answer;
      return n > limit ? Math.max(ttl, 1_000) : 0;
    } catch (error) {
      if (Date.now() - this.warned > 60_000) {
        this.warned = Date.now();
        this.log.error(`rate limits: Redis did not answer, requests pass unlimited: ${error instanceof Error ? error.message : String(error)}`);
      }
      return 0;
    }
  }
}

const routeOf = (request: FastifyRequest): string => `${request.method} ${request.url.split("?")[0] ?? request.url}`;

async function refuse(reply: FastifyReply, request: FastifyRequest, waitMs: number, scope: string, metrics: Metrics): Promise<void> {
  const seconds = Math.ceil(waitMs / 1000);
  metrics.rateLimited.inc({ scope });
  const { status, body } = earlyError("rate_limited", routeOf(request), messages.rateLimited(seconds));
  await reply.code(status).header("retry-after", String(seconds)).send(body);
}

/** Before the session exists: per IP (every request), and sign-in and the whitelist per IP. Proxies set the IP (trustProxy). */
export function ipLimitHook(limiter: RateLimiter, config: LimitConfig, metrics: Metrics) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (request.method === "OPTIONS" || SESSIONLESS.has(request.url.split("?")[0] ?? "")) return;
    const wait = await limiter.hit("ip", request.ip, config.ipPerMin);
    if (wait > 0) return refuse(reply, request, wait, "ip", metrics);
    if (request.url.startsWith("/auth/") && request.method === "POST") {
      const authWait = await limiter.hit("auth-ip", request.ip, config.authPerMin);
      if (authWait > 0) return refuse(reply, request, authWait, "auth", metrics);
    }
    /* The whitelist takes an email per request: as tight as sign-in, so a script cannot fill it from one place. */
    if (request.method === "POST" && (request.url.split("?")[0] ?? "") === "/whitelist") {
      const listWait = await limiter.hit("whitelist-ip", request.ip, config.authPerMin);
      if (listWait > 0) return refuse(reply, request, listWait, "whitelist", metrics);
    }
  };
}

/** After the session: per user (or anonymous session), and new cases per user and per IP. */
export function userLimitHook(limiter: RateLimiter, config: LimitConfig, metrics: Metrics, adminWallets: ReadonlySet<string> = new Set()) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (request.method === "OPTIONS" || SESSIONLESS.has(request.url.split("?")[0] ?? "")) return;
    const principal = principalOf(request);
    /* A read without a session (hardening B11) is nobody's: the per-IP limit is the one that counts it. */
    if (principal.csrf === null) return;
    /* An admin wallet tests without per-user limits; the daily credit cap still holds. */
    if (principal.user !== null && adminWallets.has(principal.user.wallet)) return;
    const who = principal.user?.id ?? principal.sessionId;
    const wait = await limiter.hit("user", who, config.userPerMin);
    if (wait > 0) return refuse(reply, request, wait, "user", metrics);
    if (request.method === "POST" && (request.url.split("?")[0] ?? "") === "/cases") {
      const userWait = await limiter.hit("new-case-user", who, config.newCasePerMin);
      if (userWait > 0) return refuse(reply, request, userWait, "new_case", metrics);
      const ipWait = await limiter.hit("new-case-ip", request.ip, config.newCasePerMin * 5);
      if (ipWait > 0) return refuse(reply, request, ipWait, "new_case_ip", metrics);
    }
  };
}

/**
 * A state-changing request that names an origin must come from the web's: a form posted from
 * another site is refused before it reaches a route (with SameSite=Lax and the CSRF token, a third
 * line of defense).
 */
export function originGuardHook(allowed: readonly string[]) {
  const set = new Set(allowed);
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    if (request.method !== "POST" && request.method !== "DELETE") return;
    const origin = request.headers.origin;
    if (origin === undefined || set.has(origin)) return;
    /* Same origin: the page and the API behind one host (a tunnel whose URL changes on every start). */
    if (sameHost(origin, request.headers.host)) return;
    const { status, body } = earlyError("bad_request", routeOf(request), messages.originRefused);
    await reply.code(status === 400 ? 403 : status).send(body);
  };
}

/**
 * A cap on the declared size of a request's body for some paths (POST /events: a batch of 20 small
 * events is a few KB): refused before it is read. A body without a length is bounded by the route.
 */
export function bodySizeHook(maxBytes: Readonly<Record<string, number>>) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    const max = maxBytes[request.url.split("?")[0] ?? ""];
    if (max === undefined) return;
    const declared = Number(request.headers["content-length"] ?? "0");
    if (!Number.isFinite(declared) || declared <= max) return;
    const { status, body } = earlyError("bad_request", routeOf(request), messages.bodyTooLarge(max));
    await reply.code(status).send(body);
  };
}

/** Whether an Origin header names the host the request came to. */
function sameHost(origin: string, host: string | undefined): boolean {
  if (host === undefined) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
