import { Controller, Get, Inject, NotFoundException, Param } from "@nestjs/common";
import { asc, eq } from "drizzle-orm";
import { moduleIdSchema } from "../contract/index.js";
import { buildEvents, evidenceRaw, rawResponses } from "../db/schema.js";
import type { Runtime } from "../runtime.js";
import { RUNTIME } from "./tokens.js";

/**
 * GET /internal/cases/{id}/diagnostics (INTERNAL_DIAGNOSTICS=true only; outside the contract): for
 * the case's latest build, per module, every provider call with its endpoint, cost, time and
 * whether it came from the cache; when each module ended; its gaps; and the raw answers behind each
 * evidence alias. No secret is stored, so none can be shown.
 */
@Controller("internal")
export class DiagnosticsController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  @Get("cases/:id/diagnostics")
  async diagnostics(@Param("id") id: string): Promise<unknown> {
    const { builds, live, database } = this.runtime;
    if (!this.runtime.config.internalDiagnostics) throw new NotFoundException("Diagnostics are off.");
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
            },
            calls: own.map(c => ({ provider: c.provider, endpoint: c.endpoint, cached: c.cached, ms: c.ms, credits: c.credits, outcome: c.outcome, attempts: c.attempts })),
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
      },
      modules: perModule,
      evidence,
    };
  }
}
