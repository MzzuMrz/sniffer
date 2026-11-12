import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ProviderError } from "./errors.js";
import { ProviderHttp, type HttpOptions, type RequestSpec } from "./http.js";
import { MemoryMeter } from "./meter.js";
import { MemoryRawStore } from "./raw-store.js";

/* The provider layer: cache, retries with bounded backoff, timeouts, validation, meter, no key in errors. */

const KEY = "test-key-0123456789abcdef";

function setup(responses: (() => Response | Promise<Response>)[], overrides: Partial<HttpOptions> = {}) {
  const meter = new MemoryMeter();
  const store = new MemoryRawStore();
  let calls = 0;
  const fakeFetch: typeof fetch = async (_input, init) => {
    const next = responses[Math.min(calls, responses.length - 1)];
    calls += 1;
    if (next === undefined) throw new Error("no response");
    if (init?.signal?.aborted === true) throw new Error("aborted");
    return next();
  };
  let clock = new Date("2026-11-12T12:00:00Z");
  const http = new ProviderHttp({
    fetch: fakeFetch,
    store,
    meter,
    secrets: [KEY],
    timeoutMs: 200,
    retries: 2,
    backoffMs: 5,
    maxBackoffMs: 50,
    rateLimits: {},
    now: () => clock,
    ...overrides,
  });
  return { http, meter, store, calls: () => calls, advance: (ms: number) => (clock = new Date(clock.getTime() + ms)) };
}

const spec = (overrides: Partial<RequestSpec<{ value: number }>> = {}): RequestSpec<{ value: number }> => ({
  provider: "helius",
  endpoint: "getThing",
  url: `https://example.invalid/?api-key=${KEY}`,
  method: "POST",
  body: { jsonrpc: "2.0", id: 1, method: "getThing", params: [] },
  query: { method: "getThing", params: [] },
  ttlMs: 60_000,
  schema: z.object({ value: z.number() }),
  credits: () => 1,
  jsonRpc: true,
  ...overrides,
});
const ok = (value: number) => () => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value } }), { status: 200 });

describe("provider http", () => {
  it("retries a 429 after its Retry-After, then records one call with two attempts and its credits", async () => {
    const { http, meter, calls } = setup([() => new Response("", { status: 429, headers: { "retry-after": "0" } }), ok(7)]);
    const answer = await http.request(spec(), { caseId: "1001", module: "overview" });
    expect(answer.data.value).toBe(7);
    expect(calls()).toBe(2);
    expect(meter.calls).toMatchObject([{ provider: "helius", endpoint: "getThing", outcome: "ok", attempts: 2, credits: 1, cached: false, caseId: "1001", module: "overview" }]);
  });

  it("treats a JSON-RPC 'too many requests' error as a rate limit and retries it", async () => {
    const { http, calls } = setup([() => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, error: { code: -32005, message: "Too many requests" } })), ok(3)]);
    expect((await http.request(spec(), {})).data.value).toBe(3);
    expect(calls()).toBe(2);
  });

  it("gives up after the bounded retries of a timeout, as a timeout, with 0 credits", async () => {
    const { http, meter, calls } = setup([() => new Promise<Response>(() => undefined)], { timeoutMs: 20 });
    const error = await http.request(spec(), {}).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).failure).toBe("timeout");
    expect(calls()).toBe(3);
    expect(meter.calls).toMatchObject([{ outcome: "timeout", attempts: 3, credits: 0 }]);
  });

  it("does not retry a 403, and never puts the key in the error", async () => {
    const { http, calls } = setup([() => new Response(`forbidden for https://example.invalid/?api-key=${KEY}`, { status: 403 })]);
    const error = await http.request(spec(), {}).catch((e: unknown) => e);
    expect((error as ProviderError).failure).toBe("http");
    expect((error as ProviderError).status).toBe(403);
    expect(calls()).toBe(1);
    expect(String((error as Error).message)).not.toContain(KEY);
    expect(String((error as Error).message)).toContain("<redacted>");
  });

  it("refuses an answer of the wrong shape", async () => {
    const { http } = setup([() => new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value: "seven" } }))]);
    await expect(http.request(spec(), {})).rejects.toMatchObject({ failure: "invalid" });
  });

  it("serves a fresh answer from the store: no request, no credits; asks again once the TTL passed", async () => {
    const { http, meter, calls, advance, store } = setup([ok(1)]);
    await http.request(spec(), {});
    const cached = await http.request(spec(), {});
    expect(cached.cached).toBe(true);
    expect(calls()).toBe(1);
    expect(meter.calls.map(c => [c.cached, c.credits])).toEqual([
      [false, 1],
      [true, 0],
    ]);
    advance(61_000);
    const again = await http.request(spec(), {});
    expect(again.cached).toBe(false);
    expect(calls()).toBe(2);
    /* Same query, same body: stored once (no duplicates), with its last fetch moved. */
    expect(store.size).toBe(1);
    expect(again.raw.id).toBe(cached.raw.id);
  });

  it("asks again when the build is a refresh on demand, even within the TTL", async () => {
    const { http, calls } = setup([ok(1), ok(2)]);
    await http.request(spec(), {});
    const fresh = await http.request(spec(), { fresh: true });
    expect(fresh.data.value).toBe(2);
    expect(calls()).toBe(2);
  });

  it("shares one request between identical calls already in flight", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => (release = resolve));
    const { http, calls } = setup([async () => (await gate, ok(5)())]);
    const both = Promise.all([http.request(spec(), { module: "overview" }), http.request(spec(), { module: "security" })]);
    release();
    const [a, b] = await both;
    expect([a.data.value, b.data.value, calls()]).toEqual([5, 5, 1]);
  });
});
