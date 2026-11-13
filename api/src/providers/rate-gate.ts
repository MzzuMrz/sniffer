import type { Redis } from "ioredis";

/**
 * Turns for a provider shared by every process (API, workers, watch service): each request takes
 * the next free instant of its provider, `1000 / rps` ms after the previous one, and waits until
 * then. Requests line up in the order they asked, cluster-wide, so N replicas together never pass
 * the provider's limit (ADR 0024). Redis's clock is the only clock, so pods with skewed clocks agree.
 */
export interface RateGate {
  /** Milliseconds to wait before sending. */
  reserve(provider: string, intervalMs: number): Promise<number>;
}

const RESERVE = `
local t = redis.call('TIME')
local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
local interval = tonumber(ARGV[1])
local nextAt = tonumber(redis.call('GET', KEYS[1]) or '0')
local at = math.max(now, nextAt)
redis.call('SET', KEYS[1], at + interval, 'PX', math.floor(interval * 4 + 60000))
return at - now
`;

export class RedisRateGate implements RateGate {
  constructor(
    private readonly redis: Redis,
    private readonly prefix: string,
  ) {}

  async reserve(provider: string, intervalMs: number): Promise<number> {
    const wait = await this.redis.eval(RESERVE, 1, `${this.prefix}:provider-turn:${provider}`, String(intervalMs));
    return typeof wait === "number" ? wait : Number(wait);
  }
}
