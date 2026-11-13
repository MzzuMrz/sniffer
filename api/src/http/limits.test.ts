import { randomUUID } from "node:crypto";
import { Redis } from "ioredis";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { ProviderHttp } from "../providers/http.js";
import { MemoryMeter } from "../providers/meter.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { RedisRateGate, type RateGate } from "../providers/rate-gate.js";
import { createTestDatabase, HttpSession, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";

/*
 * Limits (ADR 0024): the API's per user and per IP, in Redis so every replica shares them, answered
 * with 429 and the envelope; and the provider side, where processes take turns through Redis so
 * together they never pass a provider's rate.
 */

const REDIS_URL = process.env["REDIS_URL"] ?? "redis://127.0.0.1:63799";
let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({
    databaseUrl: db.url,
    workers: false,
    env: { RATE_LIMITS: "true", RATE_LIMIT_USER_PER_MIN: "5", RATE_LIMIT_IP_PER_MIN: "40", RATE_LIMIT_NEW_CASE_PER_MIN: "2" },
  });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

const refusal = z.object({ ok: z.literal(false), data: z.null(), error: z.object({ code: z.literal("rate_limited"), message: z.string() }), meta: z.object({ route: z.string() }) });

describe("API rate limits", () => {
  it("per user: past the limit, 429 with the envelope and Retry-After; another user is not affected", async () => {
    const session = new HttpSession(api.url);
    /* A user is a session: since hardening B11 a cookieless read opens none, so the session starts with a read of its own rows (1 of 5). */
    const statuses: number[] = [(await session.call("GET", "/watches")).status];
    for (let i = 0; i < 5; i++) statuses.push((await session.call("GET", "/cases/0142")).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    const refused = await session.call("GET", "/cases/0142");
    expect(refusal.parse(refused.body).error.message).toMatch(/^Too many requests\. Try again in \d+ s\.$/);
    expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await new HttpSession(api.url).call("GET", "/cases/0142")).status).toBe(200);
  });

  it("new cases have their own, lower limit", async () => {
    const session = new HttpSession(api.url);
    const mint = "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump";
    const statuses: number[] = [];
    for (let i = 0; i < 3; i++) statuses.push((await session.call("POST", "/cases", { mint })).status);
    expect(statuses).toEqual([201, 201, 429]);
  });

  it("per IP: many sessions from one address share its limit; probes are never limited", async () => {
    let refused = 0;
    for (let i = 0; i < 45; i++) if ((await new HttpSession(api.url).call("GET", "/cases/0142")).status === 429) refused += 1;
    expect(refused).toBeGreaterThan(0);
    for (const path of ["/health", "/ready"]) expect((await fetch(`${api.url}${path}`)).status).toBe(200);
    expect(api.runtime.metrics.rateLimited.get({ scope: "ip" })).toBeGreaterThan(0);
  });
});

describe("provider turns shared through Redis", () => {
  const redis = new Redis(REDIS_URL, { maxRetriesPerRequest: 1 });
  afterAll(() => redis.disconnect());
  const answer = () => Promise.resolve(Response.json({ jsonrpc: "2.0", id: 1, result: { n: 1 } }));
  const http = (gate: RateGate | undefined, onGateError?: (e: unknown) => void) =>
    new ProviderHttp({ fetch: answer, store: new MemoryRawStore(), meter: new MemoryMeter(), secrets: [], timeoutMs: 2_000, retries: 0, backoffMs: 1, maxBackoffMs: 1, rateLimits: { helius: 10 }, ...(gate === undefined ? {} : { gate }), ...(onGateError === undefined ? {} : { onGateError }) });
  const call = (h: ProviderHttp, i: number) =>
    h.request({ provider: "helius", endpoint: "getThing", url: "https://example.invalid/", method: "POST", body: {}, query: { i }, ttlMs: 0, schema: z.object({ n: z.number() }), credits: () => 1, jsonRpc: true }, {});

  it("two processes at 10 per second each, sharing the gate: 20 requests take about two seconds, not one", async () => {
    const prefix = `tl-gate-${randomUUID()}`;
    const a = http(new RedisRateGate(redis, prefix));
    const b = http(new RedisRateGate(redis, prefix));
    const started = performance.now();
    await Promise.all(Array.from({ length: 20 }, (_, i) => call(i % 2 === 0 ? a : b, i)));
    expect(performance.now() - started).toBeGreaterThan(1_800);
    /* Without the shared gate each process keeps its own turns: about half the time. */
    const alone = performance.now();
    await Promise.all(Array.from({ length: 20 }, (_, i) => call(i % 2 === 0 ? http(undefined) : http(undefined), i + 100)));
    expect(performance.now() - alone).toBeLessThan(1_000);
  });

  it("a gate that fails does not stop the requests: this process takes its own turns, and says so", async () => {
    const errors: unknown[] = [];
    const broken: RateGate = { reserve: () => Promise.reject(new Error("Redis is down")) };
    const h = http(broken, e => errors.push(e));
    await Promise.all(Array.from({ length: 5 }, (_, i) => call(h, i + 200)));
    expect(errors).toHaveLength(1);
  });
});
