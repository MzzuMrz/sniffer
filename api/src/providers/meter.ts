import type { ModuleId } from "../contract/index.js";

/** Who a provider call was made for: the case, the build and the module that needed it. */
export type CallContext = {
  caseId?: string;
  buildId?: string;
  module?: ModuleId;
  /** A job that is not a case's build (`study`, ADR 0038): recorded with each call for its own daily caps. */
  job?: string;
  /** Ask the provider even if the cache has a fresh answer (a refresh on demand). */
  fresh?: boolean;
};

/** One call to a provider, as the meter records it. */
export type CallRecord = CallContext & {
  provider: string;
  endpoint: string;
  /** Provider credits charged (Helius) or 0 for free providers and for answers served from cache. */
  credits: number;
  /** US dollars charged, for providers that bill per item (X); absent for the others. */
  costUsd?: number;
  ms: number;
  outcome: "ok" | "timeout" | "rate_limited" | "http" | "network" | "rpc" | "invalid" | "budget";
  cached: boolean;
  attempts: number;
  rawId?: string;
  at: Date;
};

/** Every request to a provider goes through a meter (phase 1: provider, endpoint, cost, case). */
export interface Meter {
  record(call: CallRecord): void;
}

/** Keeps the calls in memory: tests, the report script and the diagnostics of one process. */
export class MemoryMeter implements Meter {
  readonly calls: CallRecord[] = [];

  /** `limit`: keep the last calls only (a long-running process); unbounded by default (tests, scripts). */
  constructor(private readonly limit = Number.POSITIVE_INFINITY) {}

  record(call: CallRecord): void {
    this.calls.push(call);
    if (this.calls.length > this.limit) this.calls.splice(0, this.calls.length - this.limit);
  }
}

/** Sends each call to several meters (the database and an in-memory copy). */
export class TeeMeter implements Meter {
  constructor(private readonly meters: readonly Meter[]) {}

  record(call: CallRecord): void {
    for (const meter of this.meters) meter.record(call);
  }
}
