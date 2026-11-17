import type { Redis } from "ioredis";

/**
 * What a case build has spent with paid providers, against its budget (ADR 0018). A request first
 * reserves what it is expected to cost; if that would pass the budget it is not sent, and the
 * module that needed it ends partial with the reason as a gap. When the answer comes back, the
 * reservation is replaced by what it cost. Answers served from cache cost nothing and are never
 * refused.
 */
export interface BudgetLedger {
  /** Adds `credits` to the build's spend if it stays within `cap`. `used` is the spend before. */
  reserve(buildId: string, credits: number, cap: number): Promise<{ ok: boolean; used: number }>;
  /** Replaces a reservation by what the call cost (0 when it failed). */
  settle(buildId: string, reserved: number, actual: number): Promise<void>;
  used(buildId: string): Promise<number>;
}

/** The ledger key of a UTC day: what DAILY_CREDIT_CAP counts against, for every paid request of that day. */
export const dayKey = (now: Date): string => `day:${now.toISOString().slice(0, 10)}`;

/** One process: tests and scripts. */
export class MemoryBudget implements BudgetLedger {
  private readonly spent = new Map<string, number>();

  async reserve(buildId: string, credits: number, cap: number): Promise<{ ok: boolean; used: number }> {
    const used = this.spent.get(buildId) ?? 0;
    if (used + credits > cap) return { ok: false, used };
    this.spent.set(buildId, used + credits);
    return { ok: true, used };
  }

  async settle(buildId: string, reserved: number, actual: number): Promise<void> {
    this.spent.set(buildId, (this.spent.get(buildId) ?? 0) - reserved + actual);
  }

  async used(buildId: string): Promise<number> {
    return this.spent.get(buildId) ?? 0;
  }
}

/**
 * Shared by every process that runs modules of the build: one counter per build in Redis, raised
 * with INCRBY (atomic), so two modules reserving at once can never pass the budget together.
 */
export class RedisBudget implements BudgetLedger {
  constructor(
    private readonly redis: Redis,
    private readonly prefix: string,
    private readonly ttlSeconds = 86_400,
  ) {}

  private key(buildId: string): string {
    return `${this.prefix}:budget:${buildId}`;
  }

  async reserve(buildId: string, credits: number, cap: number): Promise<{ ok: boolean; used: number }> {
    const key = this.key(buildId);
    const after = await this.redis.incrby(key, credits);
    await this.redis.expire(key, this.ttlSeconds);
    if (after > cap) {
      await this.redis.decrby(key, credits);
      return { ok: false, used: after - credits };
    }
    return { ok: true, used: after - credits };
  }

  async settle(buildId: string, reserved: number, actual: number): Promise<void> {
    if (actual !== reserved) await this.redis.incrby(this.key(buildId), actual - reserved);
  }

  async used(buildId: string): Promise<number> {
    return Number((await this.redis.get(this.key(buildId))) ?? "0");
  }
}
