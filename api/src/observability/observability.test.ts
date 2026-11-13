import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ProviderHttp } from "../providers/http.js";
import { MemoryRawStore } from "../providers/raw-store.js";
import { createTestDatabase, HttpSession, startTestApi, waitUntilBuilt } from "../testing/api-harness.js";
import { createLog } from "./log.js";
import { createMetrics } from "./metrics.js";
import { MetricsMeter } from "./metrics-meter.js";
import { startOpsServer } from "./ops-server.js";

/*
 * Observability (ADR 0025): structured logs without secrets and with the case id; metrics per source
 * (latency, errors, cache hits, cost) and per module (time to ready) at GET /metrics; readiness that
 * fails when Redis or Postgres do not answer, and liveness that asks nobody.
 */

const SECRET = "helius-secret-key-0123456789";

describe("structured logs", () => {
  it("one JSON object per line, with its fields, and no secret in the message or in a field", () => {
    const lines: string[] = [];
    const log = createLog({ service: "api", format: "json", secrets: [SECRET], write: line => lines.push(line) });
    log.info(`calling https://mainnet.helius-rpc.com/?api-key=${SECRET}`, { case_id: "1001", detail: `key ${SECRET}`, ms: 12 });
    log.error("quoted \"secret\" " + SECRET);
    const first = z.object({ time: z.string(), level: z.literal("info"), service: z.literal("api"), msg: z.string(), case_id: z.literal("1001"), ms: z.literal(12) }).loose().parse(JSON.parse(lines[0] ?? ""));
    expect(first.msg).toBe("calling https://mainnet.helius-rpc.com/?api-key=<redacted>");
    for (const line of lines) expect(line).not.toContain(SECRET);
  });
});

describe("metrics", () => {
  it("per source: requests by outcome, latency, cache hits, errors, credits and dollars, in the Prometheus format", async () => {
    const metrics = createMetrics();
    let n = 0;
    const http = new ProviderHttp({
      fetch: async () => (n++ === 1 ? new Response("down", { status: 503 }) : Response.json({ jsonrpc: "2.0", id: 1, result: { v: 1 } })),
      store: new MemoryRawStore(),
      meter: new MetricsMeter(metrics),
      secrets: [],
      timeoutMs: 1_000,
      retries: 0,
      backoffMs: 1,
      maxBackoffMs: 1,
      rateLimits: {},
    });
    const spec = (q: number) => ({ provider: "helius", endpoint: "getThing", url: "https://example.invalid/", method: "POST" as const, body: {}, query: { q }, ttlMs: 60_000, schema: z.object({ v: z.number() }), credits: () => 10, jsonRpc: true });
    await http.request(spec(1), {});
    await http.request(spec(2), {}).catch(() => undefined);
    await http.request(spec(1), {});
    const text = await metrics.registry.render();
    expect(text).toContain('threadline_provider_requests_total{cached="false",endpoint="getThing",outcome="ok",provider="helius"} 1');
    expect(text).toContain('threadline_provider_requests_total{cached="true",endpoint="getThing",outcome="ok",provider="helius"} 1');
    expect(text).toContain('threadline_provider_errors_total{outcome="http",provider="helius"} 1');
    expect(text).toContain('threadline_provider_cache_hits_total{provider="helius"} 1');
    expect(text).toContain('threadline_provider_credits_total{provider="helius"} 10');
    expect(text).toMatch(/threadline_provider_request_seconds_count\{provider="helius"\} 2/);
    expect(text).toContain("# TYPE threadline_provider_request_seconds histogram");
  });

  it("per module: time to ready, served at /metrics of the operations server with the HTTP metrics", async () => {
    const db = await createTestDatabase();
    const api = await startTestApi({ databaseUrl: db.url, timeScale: 20 });
    const ops = await startOpsServer({ host: "127.0.0.1", port: 0, registry: api.runtime.metrics.registry, ready: () => api.runtime.ready() });
    try {
      const session = new HttpSession(api.url);
      const created = await session.call("POST", "/cases", { mint: "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump" });
      expect(created.status).toBe(201);
      await waitUntilBuilt(session, "0142", 20_000);
      const text = await (await fetch(`${ops.url}/metrics`)).text();
      for (const module of ["overview", "holders", "summary"]) expect(text).toMatch(new RegExp(`threadline_module_ready_seconds_count\\{module="${module}",status="(ready|partial)"\\} 1`));
      expect(text).toMatch(/threadline_http_requests_total\{method="POST",route="\/cases",status="201"\} 1/);
      expect(text).toContain('threadline_queue_entries{state="waiting"} 0');
      /* The request log line names the case. */
      expect(api.log.infos.some(line => line.startsWith("request ") && line.includes('"case_id":"0142"'))).toBe(true);
    } finally {
      await ops.close();
      await api.close();
      await db.drop();
    }
  });
});

describe("probes", () => {
  it("readiness fails when Redis does not answer; liveness still answers", async () => {
    const db = await createTestDatabase();
    const api = await startTestApi({ databaseUrl: db.url, workers: false, env: { REDIS_URL: "redis://127.0.0.1:1" } });
    try {
      const ready = await fetch(`${api.url}/ready`);
      expect(ready.status).toBe(503);
      expect(await ready.json()).toEqual({ ok: false, checks: { postgres: true, redis: false } });
      expect((await fetch(`${api.url}/health`)).status).toBe(200);
    } finally {
      await api.close();
      await db.drop();
    }
  }, 30_000);

  it("readiness passes when Postgres and Redis answer", async () => {
    const db = await createTestDatabase();
    const api = await startTestApi({ databaseUrl: db.url, workers: false });
    try {
      const ready = await fetch(`${api.url}/ready`);
      expect(await ready.json()).toEqual({ ok: true, checks: { postgres: true, redis: true } });
    } finally {
      await api.close();
      await db.drop();
    }
  });
});
