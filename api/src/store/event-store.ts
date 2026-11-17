import { count, countDistinct, gte } from "drizzle-orm";
import type { EventsInput } from "../contract/index.js";
import type { Db } from "../db/client.js";
import { events } from "../db/schema.js";

/**
 * Anonymous funnel events (ADR 0030, contract-changes.md C32). A row is a step, when the API got it,
 * the visit's random id and whether the page ran on the demo or live data, with a few flat props.
 * Nothing that names a person or a token is written here.
 */
export class EventStore {
  constructor(private readonly db: Db) {}

  /** Stores one request's events at the time the API received them. */
  async record(input: EventsInput, at: Date): Promise<number> {
    const rows = input.events.map(e => ({ at, name: e.name, visit: input.visit, mode: input.mode, props: e.props ?? {} }));
    await this.db.insert(events).values(rows);
    return rows.length;
  }

  /** Per step since `since`: how many events and how many distinct visits (GET /internal/events/funnel). */
  async funnel(since: Date): Promise<{ visits: Record<string, number>; events: Record<string, number> }> {
    const rows = await this.db
      .select({ name: events.name, events: count(), visits: countDistinct(events.visit) })
      .from(events)
      .where(gte(events.at, since))
      .groupBy(events.name);
    return {
      visits: Object.fromEntries(rows.map(r => [r.name, Number(r.visits)])),
      events: Object.fromEntries(rows.map(r => [r.name, Number(r.events)])),
    };
  }
}
