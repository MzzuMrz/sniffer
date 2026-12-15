import { Body, Controller, Delete, Get, Headers, Inject, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { FastifyReply, FastifyRequest } from "fastify";
import { RUNTIME } from "./tokens.js";
import type { Runtime } from "../runtime.js";
import { ApiService } from "./api-service.js";
import { checkAnswer, type RouteResult } from "./envelope.js";
import { principalOf, sessionOf } from "./session.js";
import { siteOf } from "./site.js";
import { streamBuildStatus } from "./status-stream.js";

/** Checks the answer against the contract and sends it. Controllers never send anything else. */
async function send(reply: FastifyReply, runtime: Runtime, result: Promise<RouteResult>): Promise<void> {
  const answer = checkAnswer(await result, message => runtime.log.error(message));
  for (const [name, value] of Object.entries(answer.headers ?? {})) void reply.header(name, value);
  await reply.code(answer.status).send(answer.body);
}

@Controller()
export class CasesController {
  constructor(
    @Inject(ApiService) private readonly api: ApiService,
    @Inject(RUNTIME) private readonly runtime: Runtime,
  ) {}

  @Post("cases")
  async createCase(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Body() body: unknown,
    @Headers("x-demo-fault") fault: string | undefined,
    @Headers("cache-control") cacheControl: string | undefined,
    @Query("evaluate") evaluate: string | undefined,
  ): Promise<void> {
    /* Live mode: `Cache-Control: no-cache` reads every source again ("bajo demanda"). */
    const refresh = /\bno-cache\b/i.test(cacheControl ?? "");
    await send(reply, this.runtime, this.api.createCase(principalOf(req), body, fault, { refresh, evaluate: evaluate === "true", ip: req.ip }));
  }

  @Get("cases/:id")
  async getCase(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string, @Query("build_id") buildId?: string): Promise<void> {
    await send(reply, this.runtime, this.api.getCase(sessionOf(req), id, buildId));
  }

  /** Build status as Server-Sent Events: current state on connect, one event per change, then `done`. */
  @Get("cases/:id/events")
  async events(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string): Promise<void> {
    await streamBuildStatus(req, reply, this.runtime, this.api, id);
  }

  @Get("cases/:id/modules/:module")
  async getModule(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Param("id") id: string,
    @Param("module") module: string,
    @Query("explain") explain: string | undefined,
    @Query("build_id") buildId: string | undefined,
  ): Promise<void> {
    await send(reply, this.runtime, this.api.getModule(sessionOf(req), id, module, { explain: explain === "1", ...(buildId === undefined ? {} : { buildId }) }));
  }

  @Get("cases/:id/links/:linkId")
  async getLink(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Param("id") id: string,
    @Param("linkId") linkId: string,
  ): Promise<void> {
    await send(reply, this.runtime, this.api.getLink(sessionOf(req), id, linkId));
  }

  @Get("cases/:id/evidence/:evidenceId")
  async getEvidence(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Param("id") id: string,
    @Param("evidenceId") evidenceId: string,
    @Query("build_id") buildId: string | undefined,
  ): Promise<void> {
    await send(reply, this.runtime, this.api.getEvidence(sessionOf(req), id, evidenceId, buildId));
  }

  @Get("cases/:id/notes")
  async listNotes(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string): Promise<void> {
    await send(reply, this.runtime, this.api.listNotes(sessionOf(req), id));
  }

  @Post("cases/:id/notes")
  async addNote(
    @Req() req: FastifyRequest,
    @Res() reply: FastifyReply,
    @Param("id") id: string,
    @Body() body: unknown,
  ): Promise<void> {
    await send(reply, this.runtime, this.api.addNote(sessionOf(req), id, body));
  }

  @Get("cases/:id/snapshots")
  async listSnapshots(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string): Promise<void> {
    await send(reply, this.runtime, this.api.listSnapshots(sessionOf(req), id));
  }

  @Post("cases/:id/snapshots")
  async takeSnapshot(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string): Promise<void> {
    await send(reply, this.runtime, this.api.takeSnapshot(sessionOf(req), id));
  }

  @Get("cases/:id/signals")
  async getSignals(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string, @Query("build_id") buildId: string | undefined): Promise<void> {
    await send(reply, this.runtime, this.api.getSignals(sessionOf(req), id, buildId));
  }

  @Get("cases/:id/share")
  async getShare(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string): Promise<void> {
    await send(reply, this.runtime, this.api.getShare(sessionOf(req), id, siteOf(req, this.runtime.config)));
  }
}

/**
 * Routes about everyone's cases and the funnel, not one visitor's: no session behind them (C31, C32). And
 * the whitelist (C40): a write that names nobody's session, behind the usual session and CSRF token.
 */
@Controller()
export class PublicController {
  constructor(
    @Inject(ApiService) private readonly api: ApiService,
    @Inject(RUNTIME) private readonly runtime: Runtime,
  ) {}

  @Get("recent-cases")
  async listRecentCases(@Res() reply: FastifyReply, @Query("limit") limit: string | undefined, @Query("mint") mint: string | undefined): Promise<void> {
    await send(reply, this.runtime, this.api.listRecentCases(limit, mint));
  }

  @Post("events")
  async recordEvents(@Res() reply: FastifyReply, @Body() body: unknown): Promise<void> {
    await send(reply, this.runtime, this.api.recordEvents(body));
  }

  @Post("whitelist")
  async joinWhitelist(@Res() reply: FastifyReply, @Body() body: unknown): Promise<void> {
    await send(reply, this.runtime, this.api.joinWhitelist(body));
  }

  @Get("launch-survival")
  async getLaunchSurvival(@Res() reply: FastifyReply, @Query("at") at: string | undefined): Promise<void> {
    await send(reply, this.runtime, this.api.getLaunchSurvival(at));
  }

  @Get("launch-survival/tokens")
  async listStudyTokens(@Res() reply: FastifyReply, @Query() query: Record<string, unknown>): Promise<void> {
    await send(reply, this.runtime, this.api.listStudyTokens(query));
  }
}

@Controller()
export class WatchesController {
  constructor(
    @Inject(ApiService) private readonly api: ApiService,
    @Inject(RUNTIME) private readonly runtime: Runtime,
  ) {}

  @Get("watches")
  async listWatches(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    await send(reply, this.runtime, this.api.listWatches(sessionOf(req)));
  }

  @Post("watches")
  async createWatch(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Body() body: unknown): Promise<void> {
    await send(reply, this.runtime, this.api.createWatch(sessionOf(req), body));
  }

  @Delete("watches/:id")
  async deleteWatch(@Req() req: FastifyRequest, @Res() reply: FastifyReply, @Param("id") id: string): Promise<void> {
    await send(reply, this.runtime, this.api.deleteWatch(sessionOf(req), id));
  }

  @Get("alerts")
  async listAlerts(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    await send(reply, this.runtime, this.api.listAlerts(sessionOf(req)));
  }

  @Post("alerts/seen")
  async markAlertsSeen(@Req() req: FastifyRequest, @Res() reply: FastifyReply): Promise<void> {
    await send(reply, this.runtime, this.api.markAlertsSeen(sessionOf(req)));
  }
}

/**
 * Probes on the API's own port (ADR 0025). Liveness asks nothing of anyone: a slow third party must
 * never get the pod restarted. Readiness asks Postgres and Redis, and only them.
 */
@Controller()
export class HealthController {
  constructor(@Inject(RUNTIME) private readonly runtime: Runtime) {}

  @Get("health")
  health(): { ok: true } {
    return { ok: true };
  }

  @Get("ready")
  async ready(@Res() reply: FastifyReply): Promise<void> {
    const state = await this.runtime.ready();
    await reply.code(state.ok ? 200 : 503).send(state);
  }
}
