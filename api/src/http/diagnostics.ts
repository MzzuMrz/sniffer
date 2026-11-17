import { timingSafeEqual } from "node:crypto";
import { BadRequestException, Controller, Get, Headers, Inject, NotFoundException, Param, Query } from "@nestjs/common";
import { asc, eq } from "drizzle-orm";
import { moduleIdSchema } from "../contract/index.js";
import { buildEvents, evidenceRaw, rawResponses } from "../db/schema.js";
import type { Runtime } from "../runtime.js";
import { EventStore } from "../store/event-store.js";
import { WatchStore } from "../watch/store.js";
import { RUNTIME } from "./tokens.js";

/**
 * GET /internal/cases/{id}/diagnostics (INTERNAL_DIAGNOSTICS=true only, with `Authorization: Bearer
 * ADMIN_TOKEN`; outside the contract; hardening B13): for
 * the case's latest build, per module, every provider call with its endpoint, cost (credits, or
 * dollars for a provider that charges per request), time and whether it came from the cache; when
 * each module ended; its gaps; and the raw answers behind each evidence alias. No secret is stored,
 * so none can be shown.
 */
@Controller("internal")
export class DiagnosticsController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  /** Off, or without the admin token: the same 404, so the routes do not tell whether they exist. */
  private guard(authorization: string | undefined): void {
    const { internalDiagnostics, adminToken } = this.runtime.config;
    const sent = Buffer.from(/^Bearer (.+)$/.exec(authorization ?? "")?.[1] ?? "");
    const expected = Buffer.from(adminToken ?? "");
    const allowed = internalDiagnostics && adminToken !== null && sent.length === expected.length && timingSafeEqual(sent, expected);
    if (!allowed) throw new NotFoundException("Diagnostics are off.");
  }

  /**
   * GET /internal/alerts/latency: how long alerts of the watch service took over the last 24 hours,
   * from the onchain event (or capture, or read) and from when the event reached the service, to
   * the alert row that GET /alerts serves (the PRD asks for under 5 minutes from the event).
   */
  @Get("alerts/latency")
  async alertLatency(@Headers("authorization") authorization: string | undefined): Promise<unknown> {
    this.guard(authorization);
    const { fromEventMs, fromReceivedMs } = await new WatchStore(this.runtime.database.db).latencies(24, new Date());
    const stats = (values: number[]) => {
      const sorted = [...values].sort((a, b) => a - b);
      const rank = (p: number) => sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? null;
      return { count: sorted.length, p50_ms: rank(0.5), p95_ms: rank(0.95), max_ms: sorted.at(-1) ?? null };
    };
    return { window_hours: 24, from_event: stats(fromEventMs), from_arrival: stats(fromReceivedMs), target_ms: 300_000 };
  }

  /**
   * GET /internal/events/funnel?days=N (default 7, at most 90): the anonymous funnel (ADR 0030). Per
   * step, how many events and how many distinct visits since N days ago. Admin only, like the rest.
   */
  @Get("events/funnel")
  async funnel(@Headers("authorization") authorization: string | undefined, @Query("days") daysParam: string | undefined): Promise<unknown> {
    this.guard(authorization);
    const days = daysParam === undefined || daysParam === "" ? 7 : Number(daysParam);
    if (!Number.isInteger(days) || days < 1 || days > 90) throw new BadRequestException("days is a whole number from 1 to 90.");
    const since = new Date(Date.now() - days * 24 * 3600 * 1000);
    const funnel = await new EventStore(this.runtime.database.db).funnel(since);
    return { since: since.toISOString(), days, ...funnel };
  }

  @Get("cases/:id/diagnostics")
  async diagnostics(@Param("id") id: string, @Headers("authorization") authorization: string | undefined): Promise<unknown> {
    this.guard(authorization);
    const { builds, live, database } = this.runtime;
    const kase = await builds.findCase(id);
    const build = kase === undefined ? undefined : await builds.cachedBuild(kase.id);
    if (kase === undefined || build === undefined) throw new NotFoundException(`No case ${id}.`);
    await live?.meter.flush();
    const calls = live === undefined ? [] : await live.evidence.calls([build.id]);
    const events = await database.db.select().from(buildEvents).where(eq(buildEvents.buildId, build.id)).orderBy(asc(buildEvents.seq));
    const gaps = await builds.gaps(build.id);
    const { modules } = await builds.status(build.id);
    const terminal = (module: string): number | null => {
      const event = events.find(e => ["ready", "partial", "failed"].includes(e.modules[module] ?? ""));
      return event === undefined ? null : event.createdAt.getTime() - build.createdAt.getTime();
    };
    const perModule = Object.fromEntries(
      moduleIdSchema.options.map(module => {
        const own = calls.filter(c => c.module === module);
        return [
          module,
          {
            status: modules[module],
            ended_ms: terminal(module),
            gaps: gaps.filter(g => g.module === module).map(g => ({ tag: g.tag, text: g.text })),
            totals: {
              calls: own.length,
              cached: own.filter(c => c.cached).length,
              credits: own.reduce((sum, c) => sum + c.credits, 0),
              ms: own.reduce((sum, c) => sum + c.ms, 0),
              failed: own.filter(c => c.outcome !== "ok").length,
              cost_usd: own.reduce((sum, c) => sum + (c.costUsd ?? 0), 0),
            },
            calls: own.map(c => ({
              provider: c.provider,
              endpoint: c.endpoint,
              cached: c.cached,
              ms: c.ms,
              credits: c.credits,
              ...(c.costUsd === null ? {} : { cost_usd: c.costUsd }),
              outcome: c.outcome,
              attempts: c.attempts,
            })),
          },
        ];
      }),
    );
    const evidence = await database.db
      .select({ alias: evidenceRaw.alias, provider: rawResponses.provider, endpoint: rawResponses.endpoint, query: rawResponses.query, hash: rawResponses.bodyHash, fetched_at: rawResponses.firstFetchedAt })
      .from(evidenceRaw)
      .innerJoin(rawResponses, eq(rawResponses.id, evidenceRaw.rawId))
      .where(eq(evidenceRaw.caseId, kase.id))
      .orderBy(asc(evidenceRaw.alias));
    return {
      case_id: kase.id,
      mint: kase.mint,
      build: { id: build.id, created_at: build.createdAt.toISOString(), refresh: build.refresh, mode: this.runtime.config.dataMode },
      totals: {
        calls: calls.length,
        cached: calls.filter(c => c.cached).length,
        credits: calls.reduce((sum, c) => sum + c.credits, 0),
        /* Providers that charge per request in dollars (X), not credits: what the meter recorded. */
        cost_usd: calls.reduce((sum, c) => sum + (c.costUsd ?? 0), 0),
      },
      modules: perModule,
      evidence,
    };
  }
}
