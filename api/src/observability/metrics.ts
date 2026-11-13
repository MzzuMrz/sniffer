/*
 * Metrics in the Prometheus text format (ADR 0025), without a client library: counters and
 * histograms with labels, and gauges read when scraped. Each process (API, workers, watch service)
 * serves its own at GET /metrics; Prometheus adds the pod.
 */

type Labels = Record<string, string>;
const key = (labels: Labels): string => JSON.stringify(Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)));
/** Labels sorted by name (a stable output), then the extra ones (`le` goes last). */
const fmt = (labels: Labels, extra: Labels = {}): string => {
  const all = [...Object.entries(labels).sort(([a], [b]) => a.localeCompare(b)), ...Object.entries(extra)];
  const parts = all.map(([k, v]) => `${k}="${v.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, "\\n")}"`);
  return parts.length === 0 ? "" : `{${parts.join(",")}}`;
};

export class Counter {
  private readonly values = new Map<string, { labels: Labels; value: number }>();
  constructor(
    readonly name: string,
    readonly help: string,
  ) {}

  inc(labels: Labels = {}, by = 1): void {
    const k = key(labels);
    const entry = this.values.get(k) ?? { labels, value: 0 };
    entry.value += by;
    this.values.set(k, entry);
  }

  get(labels: Labels = {}): number {
    return this.values.get(key(labels))?.value ?? 0;
  }

  render(): string[] {
    return [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} counter`, ...[...this.values.values()].map(e => `${this.name}${fmt(e.labels)} ${e.value}`)];
  }
}

export class Histogram {
  private readonly values = new Map<string, { labels: Labels; counts: number[]; sum: number; count: number }>();
  constructor(
    readonly name: string,
    readonly help: string,
    readonly buckets: readonly number[],
  ) {}

  observe(labels: Labels, value: number): void {
    const k = key(labels);
    const entry = this.values.get(k) ?? { labels, counts: this.buckets.map(() => 0), sum: 0, count: 0 };
    this.buckets.forEach((le, i) => {
      if (value <= le) entry.counts[i] = (entry.counts[i] ?? 0) + 1;
    });
    entry.sum += value;
    entry.count += 1;
    this.values.set(k, entry);
  }

  count(labels: Labels): number {
    return this.values.get(key(labels))?.count ?? 0;
  }

  render(): string[] {
    const lines = [`# HELP ${this.name} ${this.help}`, `# TYPE ${this.name} histogram`];
    for (const e of this.values.values()) {
      this.buckets.forEach((le, i) => lines.push(`${this.name}_bucket${fmt(e.labels, { le: String(le) })} ${e.counts[i] ?? 0}`));
      lines.push(`${this.name}_bucket${fmt(e.labels, { le: "+Inf" })} ${e.count}`);
      lines.push(`${this.name}_sum${fmt(e.labels)} ${e.sum}`);
      lines.push(`${this.name}_count${fmt(e.labels)} ${e.count}`);
    }
    return lines;
  }
}

/** A gauge read at scrape time (queue lengths, quota): one or more labelled values. */
export type Gauge = { name: string; help: string; read(): Promise<{ labels: Labels; value: number }[]> };

export class Registry {
  private readonly metrics: (Counter | Histogram)[] = [];
  private readonly gauges: Gauge[] = [];

  counter(name: string, help: string): Counter {
    const c = new Counter(name, help);
    this.metrics.push(c);
    return c;
  }

  histogram(name: string, help: string, buckets: readonly number[]): Histogram {
    const h = new Histogram(name, help, buckets);
    this.metrics.push(h);
    return h;
  }

  gauge(gauge: Gauge): void {
    this.gauges.push(gauge);
  }

  async render(): Promise<string> {
    const lines = this.metrics.flatMap(m => m.render());
    for (const g of this.gauges) {
      const values = await g.read().catch(() => []);
      lines.push(`# HELP ${g.name} ${g.help}`, `# TYPE ${g.name} gauge`, ...values.map(v => `${g.name}${fmt(v.labels)} ${v.value}`));
    }
    return `${lines.join("\n")}\n`;
  }
}

const SECONDS = [0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 20, 30, 60, 120];

/** The metrics every process records: per source (provider) and per module, and HTTP for the API. */
export function createMetrics() {
  const registry = new Registry();
  return {
    registry,
    providerRequests: registry.counter("threadline_provider_requests_total", "Requests to a data source, by provider, endpoint, outcome and whether the cache answered."),
    providerLatency: registry.histogram("threadline_provider_request_seconds", "Time of a request to a data source that reached it (cache hits excluded), retries included.", SECONDS),
    providerCacheHits: registry.counter("threadline_provider_cache_hits_total", "Answers served from the stored raw answers instead of the source."),
    providerErrors: registry.counter("threadline_provider_errors_total", "Requests to a data source that failed after their retries, by kind."),
    providerCredits: registry.counter("threadline_provider_credits_total", "Credits charged by a source (Helius)."),
    providerCostUsd: registry.counter("threadline_provider_cost_usd_total", "US dollars charged by a source that bills per request (X)."),
    moduleReady: registry.histogram("threadline_module_ready_seconds", "Time from a build's module jobs being queued to the module ending, by module and status.", SECONDS),
    httpRequests: registry.counter("threadline_http_requests_total", "API requests by route, method and status."),
    httpLatency: registry.histogram("threadline_http_request_seconds", "API request time by route and method.", [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5]),
    rateLimited: registry.counter("threadline_rate_limited_total", "Requests refused by the API's rate limits, by scope."),
    alertLatency: registry.histogram("threadline_alert_latency_seconds", "Time from the onchain event (or capture) to the alert being written.", [1, 5, 15, 30, 60, 120, 300, 600, 1800]),
  };
}
export type Metrics = ReturnType<typeof createMetrics>;
