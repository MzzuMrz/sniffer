import { describe, expect, it } from "vitest";
import { z } from "zod";
import { MemoryBudget } from "./budget.js";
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

  it("treats an error a provider reports inside a 200 as a failure: retried, never stored or cached", async () => {
    const limited = () => new Response(JSON.stringify({ code: 4029, message: "too many requests" }), { status: 200 });
    const answer = () => new Response(JSON.stringify({ code: 1, value: 9 }), { status: 200 });
    const goplus = spec({
      provider: "goplus",
      jsonRpc: false,
      method: "GET",
      body: undefined,
      schema: z.object({ value: z.number() }).loose(),
      bodyError: p => ((p as { code?: number }).code === 4029 ? { failure: "rate_limited", detail: "code 4029: too many requests" } : null),
    });
    const retried = setup([limited, answer]);
    expect((await retried.http.request(goplus, {})).data.value).toBe(9);
    expect(retried.calls()).toBe(2);
    expect(retried.store.size).toBe(1);
    const spent = setup([limited]);
    await expect(spent.http.request(goplus, {})).rejects.toMatchObject({ failure: "rate_limited" });
    expect(spent.calls()).toBe(3);
    expect(spent.store.size).toBe(0);
    expect(spent.meter.calls).toMatchObject([{ outcome: "rate_limited", attempts: 3 }]);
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

  it("does not send a request past the build's budget: a budget failure with 0 credits, never a call", async () => {
    const ledger = new MemoryBudget();
    const { http, meter, calls } = setup([ok(1), ok(2), ok(3)], { budget: { ledger, credits: 25 } });
    const paid = (n: number) => spec({ query: { method: "getThing", params: [n] }, estimate: 10, credits: () => 10 });
    await http.request(paid(1), { buildId: "b1", module: "funding" });
    await http.request(paid(2), { buildId: "b1", module: "funding" });
    const error = await http.request(paid(3), { buildId: "b1", module: "funding" }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ProviderError);
    expect((error as ProviderError).failure).toBe("budget");
    expect((error as ProviderError).retryable).toBe(false);
    expect((error as Error).message).toContain("the case's budget of 25 credits was spent (20 used, this request needs 10)");
    expect(calls()).toBe(2);
    expect(meter.calls.at(-1)).toMatchObject({ outcome: "budget", credits: 0, attempts: 0, buildId: "b1" });
    /* Another build has its own budget; an answer already stored costs nothing and is served. */
    await expect(http.request(paid(3), { buildId: "b2" })).resolves.toMatchObject({ data: { value: 3 } });
    await expect(http.request(paid(1), { buildId: "b1" })).resolves.toMatchObject({ cached: true });
    expect(await http.spent("b1")).toBe(20);
  });

  it("settles each reservation with what the answer cost; a failed call is charged what its sent attempts cost, a 429 nothing", async () => {
    /* Hardening B10: failed calls count in the cost too (the provider may bill them); before, a failure freed its reservation. */
    const ledger = new MemoryBudget();
    const { http } = setup([() => new Response("", { status: 403 }), ok(4)], { budget: { ledger, credits: 100 } });
    await http.request(spec({ query: { n: 1 }, estimate: 30, credits: () => 30 }), { buildId: "b" }).catch(() => undefined);
    expect(await ledger.used("b")).toBe(30);
    await http.request(spec({ query: { n: 2 }, estimate: 30, credits: () => 12 }), { buildId: "b" });
    expect(await ledger.used("b")).toBe(42);
    const limited = setup([() => new Response("", { status: 429, headers: { "retry-after": "0" } })], { budget: { ledger, credits: 100 }, retries: 0 });
    await limited.http.request(spec({ query: { n: 3 }, estimate: 30 }), { buildId: "c" }).catch(() => undefined);
    expect(await ledger.used("c")).toBe(0);
  });

  it("a daily cap covers every paid request, a build's or not; past it nothing is sent", async () => {
    const ledger = new MemoryBudget();
    const { http, calls } = setup([ok(1)], { budget: { ledger, credits: 1_000, dailyCredits: 25 } });
    await http.request(spec({ query: { n: 1 }, estimate: 10, credits: () => 10 }), { buildId: "a" });
    await http.request(spec({ query: { n: 2 }, estimate: 10, credits: () => 10 }), {});
    const refused = await http.request(spec({ query: { n: 3 }, estimate: 10, credits: () => 10 }), { buildId: "b" }).catch((e: unknown) => e);
    expect((refused as ProviderError).failure).toBe("budget");
    expect((refused as ProviderError).detail).toMatch(/^today's budget of 25 credits for all cases was spent/);
    expect(calls()).toBe(2);
    expect(await ledger.used("b")).toBe(0);
  });

  it("opens a provider's circuit after repeated 429s: no request is sent until it closes", async () => {
    const { http, calls } = setup([() => new Response("", { status: 429, headers: { "retry-after": "0" } })], { retries: 0, circuit: { failures: 3, openMs: 60_000 } });
    for (let i = 0; i < 3; i++) await http.request(spec({ query: { i } }), {}).catch(() => undefined);
    expect(calls()).toBe(3);
    const open = await http.request(spec({ query: { i: 9 } }), {}).catch((e: unknown) => e);
    expect((open as ProviderError).failure).toBe("rate_limited");
    expect((open as ProviderError).detail).toMatch(/^circuit open/);
    expect(calls()).toBe(3);
  });

  it("never lets two requests in flight pass the budget together", async () => {
    const ledger = new MemoryBudget();
    let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => (release = resolve));
    const { http, calls } = setup([async () => (await gate, ok(1)())], { budget: { ledger, credits: 15 } });
    const both = Promise.allSettled([
      http.request(spec({ query: { n: 1 }, estimate: 10, credits: () => 10 }), { buildId: "b" }),
      http.request(spec({ query: { n: 2 }, estimate: 10, credits: () => 10 }), { buildId: "b" }),
    ]);
    release();
    const [first, second] = await both;
    expect([first.status, second.status]).toEqual(["fulfilled", "rejected"]);
    expect(calls()).toBe(1);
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
