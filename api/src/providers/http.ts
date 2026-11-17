import { z } from "zod";
import { dayKey, type BudgetLedger } from "./budget.js";
import { ProviderError, redact, type ProviderFailure } from "./errors.js";
import type { RateGate } from "./rate-gate.js";
import { guardedFetch, pinnedFetch, resolveAll, type Connect, type Resolve } from "./safe-fetch.js";
import type { CallContext, Meter } from "./meter.js";
import { queryHashOf, type RawRef, type RawStore } from "./raw-store.js";

/** A request to a provider, described without secrets except in `url`. */
export type RequestSpec<T> = {
  provider: string;
  /** Method or path, as the meter and the logs name it (`getProgramAccountsV2`, `tokens/v1`). */
  endpoint: string;
  /** May carry the API key: never logged, never stored. */
  url: string;
  method: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  /** What is asked, without secrets: hashed for the cache and stored with the response. */
  query: unknown;
  /** How long a stored answer to the same query is served instead of asking again; 0 = always ask. */
  ttlMs: number;
  /** Validates the answer (JSON-RPC: the `result`). An answer that does not match is an error. */
  schema: z.ZodType<T>;
  /** Credits the provider charges for this answer. */
  credits: (data: T) => number;
  /** Credits expected before asking, reserved against the case's budget (0: a free provider). */
  estimate?: number;
  /** US dollars the provider charges for this answer (providers that bill per item, like X). */
  costUsd?: (data: T) => number;
  /** `text`: the answer is HTML or plain text, not JSON. */
  responseType?: "json" | "text";
  /**
   * What is kept of the answer: validated, stored and cached instead of the whole body (an archived
   * page keeps only the fields the module shows). Applied after the JSON-RPC envelope.
   */
  keep?: (payload: unknown) => unknown;
  /** A longer or shorter timeout than the provider layer's, for this request. */
  timeoutMs?: number;
  /** JSON-RPC: unwrap `result`, turn `error` into a ProviderError. */
  jsonRpc?: boolean;
  /**
   * An error the provider reports inside a 200 answer (GoPlus: `{"code":4029,"message":"too many
   * requests"}`): a ProviderError like an HTTP one, retried when it can be, never stored or cached.
   */
  bodyError?: (payload: unknown) => { failure: "rate_limited" | "http"; detail: string; status?: number } | null;
  /** Extra request headers. May carry a credential (X's bearer token): never logged, never stored. */
  headers?: Record<string, string>;
  /** The URL comes from someone else (a token's metadata URI): fetched under the SSRF guard (safe-fetch.ts). */
  untrustedUrl?: boolean;
};

export type Fetched<T> = { data: T; raw: RawRef; cached: boolean };
type Paid<T> = Fetched<T> & { credits: number };

export type HttpOptions = {
  fetch: typeof fetch;
  store: RawStore;
  meter: Meter;
  /** Values that must never appear in an error, a log line or a stored row. */
  secrets: string[];
  timeoutMs: number;
  /** Retries after the first attempt, for retryable failures only. */
  retries: number;
  /** First backoff, doubled on each retry, plus jitter. */
  backoffMs: number;
  /** Upper bound of one wait, Retry-After included. */
  maxBackoffMs: number;
  /** Requests per second per provider. */
  rateLimits: Record<string, number>;
  /**
   * Where the turns are taken: shared by every process (Redis) when given, else this process only.
   * If the shared gate fails, the process falls back to its own turns and says so once.
   */
  gate?: RateGate;
  /** How the SSRF guard resolves host names (tests inject one; DNS by default). */
  resolve?: Resolve;
  /** How the SSRF guard connects to the address it checked (pinned https by default; tests simulate a network). */
  connect?: Connect;
  onGateError?: (error: unknown) => void;
  /**
   * Credits one case build may spend, and every paid request together per UTC day (hardening B10:
   * a refresh opened a new build budget, so the build cap alone bounded nothing). Past either, the
   * request is not sent (ADR 0018).
   */
  budget?: { ledger: BudgetLedger; credits: number; dailyCredits?: number };
  /** Consecutive 429s of a provider that open its circuit, and how long it stays open (hardening B10). */
  circuit?: { failures: number; openMs: number };
  now?: () => Date;
};

/** Credits a failed call is charged (its attempts that reached the provider), for the budget's settlement. */
const charged = new WeakMap<ProviderError, number>();

const jsonRpcEnvelope = z.object({
  result: z.unknown().optional(),
  error: z.object({ code: z.number(), message: z.string() }).loose().optional(),
});

/**
 * The only way the backend talks to a data provider: cache lookup in the raw store, a per-provider
 * rate limit, a timeout, bounded retries with backoff (Retry-After honoured up to a cap), runtime
 * validation, storage of the raw answer with its hash, and one meter record per request. Calls with
 * the same query that are already in flight share one request.
 */
export class ProviderHttp {
  private readonly inflight = new Map<string, Promise<Fetched<unknown>>>();
  private readonly nextSlot = new Map<string, number>();
  /** The shared gate failed: local turns for 30 s, then the gate is tried again. */
  private gateDown = false;
  /** Per provider: consecutive 429s and until when its circuit is open (per process). */
  private readonly circuits = new Map<string, { consecutive: number; openUntil: number }>();
  private readonly now: () => Date;

  constructor(private readonly options: HttpOptions) {
    this.now = options.now ?? (() => new Date());
  }

  async request<T>(spec: RequestSpec<T>, ctx: CallContext, signal?: AbortSignal): Promise<Fetched<T>> {
    const queryHash = queryHashOf(spec.provider, spec.endpoint, spec.query);
    if (spec.ttlMs > 0 && ctx.fresh !== true) {
      const hit = await this.options.store.fresh(queryHash, new Date(this.now().getTime() - spec.ttlMs));
      if (hit !== undefined) {
        const parsed = spec.schema.safeParse(hit.body);
        if (parsed.success) {
          this.record(spec, ctx, { credits: 0, ms: 0, outcome: "ok", cached: true, attempts: 0, rawId: hit.ref.id });
          return { data: parsed.data, raw: hit.ref, cached: true };
        }
      }
    }
    const key = `${queryHash}|${spec.ttlMs > 0 ? "cache" : "live"}`;
    const running = this.inflight.get(key);
    if (running !== undefined && spec.ttlMs > 0) {
      const shared = (await running) as Fetched<T>;
      this.record(spec, ctx, { credits: 0, ms: 0, outcome: "ok", cached: true, attempts: 0, rawId: shared.raw.id });
      return { ...shared, cached: true };
    }
    const promise = this.withinBudget(spec, ctx, () => this.fetchWithRetries(spec, queryHash, ctx, signal));
    this.inflight.set(key, promise as Promise<Fetched<unknown>>);
    try {
      const { credits: _credits, ...fetched } = await promise;
      return fetched;
    } finally {
      this.inflight.delete(key);
    }
  }

  /** What the build has spent with paid providers so far. */
  async spent(buildId: string): Promise<number> {
    return this.options.budget === undefined ? 0 : this.options.budget.ledger.used(buildId);
  }

  /**
   * Reserves the request's expected cost against the build's budget, sends it, then settles the
   * reservation with what it cost. Past the budget the request is not sent: a `budget` failure,
   * recorded with 0 credits, that the module turns into a gap (never an error).
   */
  private async withinBudget<T>(spec: RequestSpec<T>, ctx: CallContext, send: () => Promise<Paid<T>>): Promise<Paid<T>> {
    const budget = this.options.budget;
    const estimate = spec.estimate ?? 0;
    if (budget === undefined || estimate <= 0) return send();
    const refuse = (detail: string, scope: "build" | "day"): never => {
      this.record(spec, ctx, { credits: 0, ms: 0, outcome: "budget", cached: false, attempts: 0 });
      throw new ProviderError(spec.provider, spec.endpoint, "budget", detail, undefined, scope);
    };
    /* The day's cap first: it covers every paid request, a build's or not (a wallet check, the watch service). */
    const day = dayKey(this.now());
    const daily = budget.dailyCredits;
    if (daily !== undefined) {
      const reservedDay = await budget.ledger.reserve(day, estimate, daily);
      if (!reservedDay.ok) refuse(`today's budget of ${daily.toLocaleString("en-US")} credits for all cases was spent (${reservedDay.used.toLocaleString("en-US")} used, this request needs ${estimate})`, "day");
    }
    if (ctx.buildId !== undefined) {
      const reserved = await budget.ledger.reserve(ctx.buildId, estimate, budget.credits);
      if (!reserved.ok) {
        if (daily !== undefined) await budget.ledger.settle(day, estimate, 0);
        refuse(`the case's budget of ${budget.credits.toLocaleString("en-US")} credits was spent (${reserved.used.toLocaleString("en-US")} used, this request needs ${estimate})`, "build");
      }
    }
    let actual = 0;
    try {
      const paid = await send();
      actual = paid.credits;
      return paid;
    } catch (error) {
      /* A failed call is charged too: what its sent attempts were expected to cost. */
      actual = error instanceof ProviderError ? (charged.get(error) ?? 0) : 0;
      throw error;
    } finally {
      if (daily !== undefined) await budget.ledger.settle(day, estimate, actual);
      if (ctx.buildId !== undefined) await budget.ledger.settle(ctx.buildId, estimate, actual);
    }
  }

  /** Whether a provider's circuit is open: it answered 429 too many times in a row (hardening B10). */
  private circuitOpen(provider: string): boolean {
    const state = this.circuits.get(provider);
    return state !== undefined && state.openUntil > Date.now();
  }

  private noteOutcome(provider: string, failure: ProviderFailure | "ok"): void {
    const circuit = this.options.circuit ?? { failures: 5, openMs: 30_000 };
    const state = this.circuits.get(provider) ?? { consecutive: 0, openUntil: 0 };
    if (failure === "rate_limited") {
      state.consecutive += 1;
      if (state.consecutive >= circuit.failures) {
        state.openUntil = Date.now() + circuit.openMs;
        state.consecutive = 0;
      }
    } else if (failure === "ok") state.consecutive = 0;
    this.circuits.set(provider, state);
  }

  private async fetchWithRetries<T>(spec: RequestSpec<T>, queryHash: string, ctx: CallContext, signal?: AbortSignal): Promise<Paid<T>> {
    const started = Date.now();
    let attempt = 0;
    let cost = 0;
    for (;;) {
      attempt += 1;
      /* An open circuit: no request, no retry, until it closes (a 429 storm is not retried blindly). */
      if (this.circuitOpen(spec.provider)) {
        const open = new ProviderError(spec.provider, spec.endpoint, "rate_limited", "circuit open: the provider answered 429 repeatedly; requests pause for a while");
        this.record(spec, ctx, { credits: cost, ms: Date.now() - started, outcome: "rate_limited", cached: false, attempts: attempt - 1 });
        charged.set(open, cost);
        throw open;
      }
      try {
        const { data, body } = await this.once(spec, signal);
        this.noteOutcome(spec.provider, "ok");
        const raw = await this.options.store.save(
          { provider: spec.provider, endpoint: spec.endpoint, query: spec.query, queryHash, body },
          this.now(),
        );
        const credits = spec.credits(data);
        const costUsd = spec.costUsd?.(data);
        this.record(spec, ctx, { credits, ms: Date.now() - started, outcome: "ok", cached: false, attempts: attempt, rawId: raw.id, ...(costUsd === undefined ? {} : { costUsd }) });
        return { data, raw, cached: false, credits };
      } catch (error) {
        const failure = this.asProviderError(spec, error);
        this.noteOutcome(spec.provider, failure.error.failure);
        /* What an attempt that reached the provider costs even when it fails (a 429 is not charged). */
        if (failure.error.failure !== "rate_limited") cost += spec.estimate ?? 0;
        const aborted = signal?.aborted === true;
        if (aborted || !failure.error.retryable || attempt > this.options.retries) {
          this.record(spec, ctx, { credits: cost, ms: Date.now() - started, outcome: failure.error.failure, cached: false, attempts: attempt });
          charged.set(failure.error, cost);
          throw failure.error;
        }
        const backoff = Math.min(this.options.maxBackoffMs, this.options.backoffMs * 2 ** (attempt - 1));
        const wait = Math.min(this.options.maxBackoffMs, failure.retryAfterMs ?? backoff + Math.floor(Math.random() * this.options.backoffMs));
        await sleep(wait, signal);
      }
    }
  }

  /** One HTTP exchange: rate limit, timeout, status, JSON, JSON-RPC envelope and schema. */
  private async once<T>(spec: RequestSpec<T>, signal?: AbortSignal): Promise<{ data: T; body: unknown }> {
    await this.slot(spec.provider, signal);
    const timeoutMs = spec.timeoutMs ?? this.options.timeoutMs;
    const timeout = AbortSignal.timeout(timeoutMs);
    const combined = signal === undefined ? timeout : AbortSignal.any([timeout, signal]);
    let response: Response;
    try {
      /* Raced against the signal too: a fetch that ignores its signal still ends at the timeout. */
      const init: RequestInit = {
        method: spec.method,
        headers: {
          accept: spec.responseType === "text" ? "text/html,text/plain;q=0.9,*/*;q=0.5" : "application/json",
          ...(spec.body === undefined ? {} : { "content-type": "application/json" }),
          ...spec.headers,
        },
        ...(spec.body === undefined ? {} : { body: JSON.stringify(spec.body) }),
        signal: combined,
      };
      response = await Promise.race([
        /* A URL someone else chose (a token's metadata URI) goes through the guard (hardening B8). */
        spec.untrustedUrl === true
          ? guardedFetch(spec.url, init, { connect: this.options.connect ?? pinnedFetch, resolve: this.options.resolve ?? resolveAll })
          : this.options.fetch(spec.url, init),
        aborted(combined),
      ]);
    } catch (error) {
      /* One answer for every way an untrusted URL fails: a gap never tells a refusal from a timeout. */
      if (spec.untrustedUrl === true) throw new ProviderError(spec.provider, spec.endpoint, "http", "the URL could not be read");
      if (timeout.aborted) throw new ProviderError(spec.provider, spec.endpoint, "timeout", `no answer within ${timeoutMs} ms`);
      if (signal?.aborted === true) throw new ProviderError(spec.provider, spec.endpoint, "timeout", "the module deadline passed");
      throw new ProviderError(spec.provider, spec.endpoint, "network", this.clean(error instanceof Error ? error.message : String(error)));
    }
    if (response.status === 429) {
      throw new RetryAfter(new ProviderError(spec.provider, spec.endpoint, "rate_limited", "too many requests", 429), retryAfterMs(response.headers));
    }
    if (!response.ok) {
      throw new ProviderError(spec.provider, spec.endpoint, "http", this.clean(await response.text().catch(() => "")).slice(0, 200), response.status);
    }
    let body: unknown;
    try {
      body = spec.responseType === "text" ? await response.text() : await response.json();
    } catch {
      if (timeout.aborted) throw new ProviderError(spec.provider, spec.endpoint, "timeout", `no answer within ${timeoutMs} ms`);
      throw new ProviderError(spec.provider, spec.endpoint, "invalid", spec.responseType === "text" ? "the answer could not be read" : "the answer is not JSON");
    }
    let payload: unknown = body;
    if (spec.jsonRpc === true) {
      const envelope = jsonRpcEnvelope.safeParse(body);
      if (!envelope.success) throw new ProviderError(spec.provider, spec.endpoint, "invalid", "not a JSON-RPC answer");
      const rpcError = envelope.data.error;
      if (rpcError !== undefined) {
        const limited = rpcError.code === -32005 || rpcError.code === 429 || /too many requests|rate limit/i.test(rpcError.message);
        throw new ProviderError(spec.provider, spec.endpoint, limited ? "rate_limited" : "rpc", this.clean(`${rpcError.code} ${rpcError.message}`).slice(0, 200));
      }
      payload = envelope.data.result;
    }
    const reported = spec.bodyError?.(payload) ?? null;
    if (reported !== null) throw new ProviderError(spec.provider, spec.endpoint, reported.failure, this.clean(reported.detail).slice(0, 200), reported.status);
    if (spec.keep !== undefined) payload = spec.keep(payload);
    const parsed = spec.schema.safeParse(payload);
    if (!parsed.success) {
      throw new ProviderError(spec.provider, spec.endpoint, "invalid", `the answer does not have the expected shape: ${z.prettifyError(parsed.error).slice(0, 300)}`);
    }
    return { data: parsed.data, body: payload };
  }

  private asProviderError(spec: { provider: string; endpoint: string }, error: unknown): { error: ProviderError; retryAfterMs?: number } {
    if (error instanceof RetryAfter) return { error: error.error, ...(error.ms === undefined ? {} : { retryAfterMs: error.ms }) };
    if (error instanceof ProviderError) return { error };
    return { error: new ProviderError(spec.provider, spec.endpoint, "network", this.clean(error instanceof Error ? error.message : String(error))) };
  }

  /** Waits for this provider's next turn: `rateLimits[provider]` per second, across processes when a gate is set. */
  private async slot(provider: string, signal?: AbortSignal): Promise<void> {
    const rps = this.options.rateLimits[provider];
    if (rps === undefined || rps <= 0) return;
    if (this.options.gate !== undefined && !this.gateDown) {
      try {
        const wait = await this.options.gate.reserve(provider, 1000 / rps);
        if (wait > 0) await sleep(wait, signal);
        return;
      } catch (error) {
        if (signal?.aborted === true) throw error;
        /* Said once, when it goes down (requests in flight fail together). */
        if (!this.gateDown) {
          this.gateDown = true;
          this.options.onGateError?.(error);
          setTimeout(() => (this.gateDown = false), 30_000).unref();
        }
      }
    }
    const now = Date.now();
    const next = Math.max(now, this.nextSlot.get(provider) ?? now);
    this.nextSlot.set(provider, next + 1000 / rps);
    if (next > now) await sleep(next - now, signal);
  }

  private record(
    spec: { provider: string; endpoint: string },
    ctx: CallContext,
    call: { credits: number; ms: number; outcome: ProviderFailure | "ok"; cached: boolean; attempts: number; rawId?: string; costUsd?: number },
  ): void {
    const { fresh: _fresh, ...who } = ctx;
    this.options.meter.record({ ...who, provider: spec.provider, endpoint: spec.endpoint, ...call, at: this.now() });
  }

  private clean(text: string): string {
    return redact(text, this.options.secrets);
  }
}

class RetryAfter extends Error {
  constructor(
    readonly error: ProviderError,
    readonly ms: number | undefined,
  ) {
    super(error.message);
  }
}

function retryAfterMs(headers: Headers): number | undefined {
  const value = headers.get("retry-after");
  if (value === null) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? undefined : Math.max(0, date - Date.now());
}

/** Rejects when the signal aborts. */
function aborted(signal: AbortSignal): Promise<never> {
  return new Promise((_resolve, reject) => {
    if (signal.aborted) reject(signal.reason);
    else signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted === true) {
      reject(signal.reason);
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, ms);
    function abort(): void {
      clearTimeout(timer);
      reject(signal?.reason);
    }
    signal?.addEventListener("abort", abort, { once: true });
  });
}
