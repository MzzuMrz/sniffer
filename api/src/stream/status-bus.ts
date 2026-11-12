import { Redis } from "ioredis";
import { z } from "zod";
import { moduleStatusMapSchema } from "../contract/index.js";
import type { StatusChange } from "../store/build-store.js";

const changeSchema = z.strictObject({
  buildId: z.string().min(1),
  caseId: z.string().min(1),
  seq: z.number().int().positive(),
  modules: moduleStatusMapSchema,
});

type Listener = (change: StatusChange) => void;

/**
 * Status changes travel from the workers to the HTTP processes over Redis pub/sub, one channel per
 * build. Redis is not the source of truth: a subscriber always reads the current state from
 * Postgres first and uses the bus only for what changes after that.
 */
export class StatusBus {
  private readonly subscriber: Redis;
  private readonly listeners = new Map<string, Set<Listener>>();

  constructor(
    private readonly publisher: Redis,
    private readonly prefix: string,
  ) {
    this.subscriber = publisher.duplicate();
    this.subscriber.on("message", (channel: string, message: string) => {
      const parsed = changeSchema.safeParse(JSON.parse(message));
      if (!parsed.success) return;
      for (const listener of this.listeners.get(channel) ?? []) listener(parsed.data);
    });
  }

  private channel(buildId: string): string {
    return `${this.prefix}:build:${buildId}`;
  }

  async publish(change: StatusChange): Promise<void> {
    await this.publisher.publish(this.channel(change.buildId), JSON.stringify(change));
  }

  /** Listens to one build until the returned function is called. */
  async subscribe(buildId: string, listener: Listener): Promise<() => Promise<void>> {
    const channel = this.channel(buildId);
    let set = this.listeners.get(channel);
    if (set === undefined) {
      set = new Set();
      this.listeners.set(channel, set);
      await this.subscriber.subscribe(channel);
    }
    set.add(listener);
    return async () => {
      const current = this.listeners.get(channel);
      if (current === undefined) return;
      current.delete(listener);
      if (current.size === 0) {
        this.listeners.delete(channel);
        await this.subscriber.unsubscribe(channel);
      }
    };
  }

  async close(): Promise<void> {
    this.listeners.clear();
    this.subscriber.disconnect();
  }
}
