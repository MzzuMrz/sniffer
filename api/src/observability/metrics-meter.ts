import type { CallRecord, Meter } from "../providers/meter.js";
import type { Metrics } from "./metrics.js";

/** Every provider call as metrics: requests, latency, cache hits, errors, credits and dollars per source. */
export class MetricsMeter implements Meter {
  constructor(private readonly metrics: Metrics) {}

  record(call: CallRecord): void {
    const provider = { provider: call.provider };
    this.metrics.providerRequests.inc({ provider: call.provider, endpoint: call.endpoint, outcome: call.outcome, cached: String(call.cached) });
    if (call.cached) {
      this.metrics.providerCacheHits.inc(provider);
      return;
    }
    if (call.outcome !== "budget") this.metrics.providerLatency.observe(provider, call.ms / 1000);
    if (call.outcome !== "ok") this.metrics.providerErrors.inc({ provider: call.provider, outcome: call.outcome });
    if (call.credits > 0) this.metrics.providerCredits.inc(provider, call.credits);
    if (call.costUsd !== undefined && call.costUsd > 0) this.metrics.providerCostUsd.inc(provider, call.costUsd);
  }
}
