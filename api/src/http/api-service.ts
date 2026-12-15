import { resolveRule, ruleFromId, type RuleParams } from "../watch/catalog.js";
import { z } from "zod";
import { moduleExplainSchema } from "../presenters/index.js";
import {
  BASE58_ADDRESS,
  displayValuesSchema,
  eventsInputSchema,
  whitelistInputSchema,
  RECENT_CASES_DEFAULT,
  RECENT_CASES_MAX,
  RECENT_TEXT_MAX,
  NOTE_MAX_LENGTH,
  linkSchema,
  moduleIdSchema,
  watchKindSchema,
  type DisplayValues,
  type ModuleId,
} from "../contract/index.js";
import { parseDemoFaults } from "../demo/demo-source.js";
import { type Eligibility, walletEligible } from "../auth/eligibility.js";
import type { Principal } from "../auth/store.js";
import { isMintAccount } from "../live/readers.js";
import { NOT_READ } from "../presenters/live.js";
import { dayKey } from "../providers/budget.js";
import { isDayCapRefusal } from "../providers/errors.js";
import type { Runtime } from "../runtime.js";
import type { BuildRow } from "../store/build-store.js";
import { EventStore } from "../store/event-store.js";
import { whitelist } from "../db/schema.js";
import { isoInstant } from "../store/time.js";
import { fail, messages, ok, type RouteResult } from "./envelope.js";
import { shareLink, type Site } from "./site.js";
import { answerOf } from "../signals/derive.js";
import { DEPLOYER_BUCKETS, STUDY_OUTCOMES, STUDY_TOKENS_DEFAULT, STUDY_TOKENS_MAX } from "../contract/study.js";
import { GECKOTERMINAL_POOL } from "../contract/modules/deployer.js";
import { StudyStore } from "../study/store.js";

/** The study's answers are about no one: a shared cache keeps them a minute, a CDN ten (C34). */
const STUDY_CACHE = { "cache-control": "public, max-age=60", "cdn-cache-control": "public, max-age=600" };
/** The study's first day when it is off in this process (its pictures are still served). */
const STUDY_DEFAULT_FROM = "2026-11-01";

/** The watch rule that reads a token's groups of related wallets (ADR 0021). */
const CLUSTER_RULE = "token.cluster_change_over";

const SERVED = new Set(["ready", "partial"]);

/** Largest body POST /events reads (20 small events take a few KB). */
export const EVENTS_MAX_BYTES = 16_384;

/**
 * A token's own name or symbol for a list (C31): third-party text, so control and format characters
 * (line breaks, zero-width, direction overrides) go, spaces fold, and it is cut to 40 UTF-16 units
 * on a whole character. Null when there is nothing left, or when the overview could not read it.
 */
export function listText(value: unknown, unread: readonly string[] = []): string | null {
  if (typeof value !== "string") return null;
  const flat = value.replace(/[\p{Cc}\p{Cf}]+/gu, " ").replace(/\s+/g, " ").trim();
  if (flat === "" || unread.includes(flat)) return null;
  if (flat.length <= RECENT_TEXT_MAX) return flat;
  let cut = "";
  for (const char of flat) {
    if (cut.length + char.length > RECENT_TEXT_MAX - 1) break;
    cut += char;
  }
  return `${cut.trimEnd()}…`;
}

/** `String(value || "")`: how the mock reads every input, falsy values included. */
const asText = (value: unknown): string => String(value || "");

const field = (body: unknown, key: string): unknown =>
  typeof body === "object" && body !== null ? (body as Record<string, unknown>)[key] : undefined;

/** The field explain mode adds to a module answer. */
const explainFieldsSchema = z.strictObject({ explain: z.strictObject({ module: z.string(), items: moduleExplainSchema }) });

/**
 * The routes of web/js/mock-api.js, one method each, with the mock's validations, codes and
 * messages, over real storage. Every method gets the caller's session. Controllers only translate
 * HTTP into these calls; the contract check happens on the way out.
 */
export class ApiService {
  private readonly events: EventStore;

  constructor(private readonly rt: Runtime) {
    this.events = new EventStore(rt.database.db);
  }

  /**
   * POST /cases. Demo: any valid mint opens the demo case; `demo` says so. Live (ADR 0023): a mint
   * that already has a case answers it as it stands (no quota, no rebuild); a new mint needs a
   * signed-in wallet with history, spends one free analysis and waits its turn in the queue; a
   * refresh on demand (`Cache-Control: no-cache`) needs a signed-in wallet and queues a rebuild.
   */
  async createCase(
    principal: Principal,
    body: unknown,
    faultHeader: string | string[] | undefined,
    options: { refresh?: boolean; evaluate?: boolean; ip?: string } = {},
  ): Promise<RouteResult> {
    const route = "POST /cases";
    const value = asText(field(body, "mint")).trim();
    if (!BASE58_ADDRESS.test(value)) return fail("createCase", route, "invalid_mint", messages.invalidMint);
    if (options.evaluate && principal.user === null) return fail("createCase", route, "unauthenticated", messages.evaluatorUnauthenticated);
    const { web, builds, queues, bus, log, config } = this.rt;
    /* Live first: x-demo-fault is never read there (hardening B9). */
    if (config.dataMode === "live") return this.createLiveCase(principal, value, options.refresh === true, options.ip ?? null);
    const { faults, ignored } = parseDemoFaults(faultHeader);
    if (ignored.length > 0) log.info(`x-demo-fault entries ignored: ${ignored.join(", ")}`);

    const { build, change } = await builds.createBuild({ caseId: web.caseId, sessionId: principal.ownerId, mint: value, faults, refresh: options.refresh === true });
    try {
      await queues.enqueueBuild(build, faults, build.createdAt.getTime());
    } catch (error) {
      /* Without jobs the build would stay queued forever: close every module with its gap. */
      for (const module of moduleIdSchema.options) {
        await builds.recordGap(build.id, module, { tag: "queue_unavailable", text: "the module job could not be queued" });
        await bus.publish(await builds.setStatus(build.id, module, "failed")).catch(() => undefined);
      }
      throw error;
    }
    await bus.publish(change);
    return ok("createCase", route, { case_id: build.caseId, mint: value, demo: value !== web.mint, modules: change.modules }, { status: 201 });
  }

  private async createLiveCase(principal: Principal, mint: string, refresh: boolean, ip: string | null): Promise<RouteResult> {
    const route = "POST /cases";
    const { builds, bus, queue, log } = this.rt;
    const existing = await builds.findCaseByMint(mint);
    const answer = async (caseId: string, buildId: string, rebuilt?: { state: "queued" | "skipped"; next_at: string | null }) => {
      const { modules } = await builds.status(buildId);
      const place = await queue.state(buildId);
      return ok(
        "createCase",
        route,
        { case_id: caseId, mint, demo: false, modules, ...(place === null ? {} : { queue: place }), ...(rebuilt === undefined ? {} : { refresh: rebuilt }) },
        { status: 201 },
      );
    };
    if (existing !== undefined) {
      /* Already asked for: the case as it stands, waiting, building or built. Never a second free analysis. */
      const pending = await queue.pendingBuild(existing.id);
      const latest = pending ?? (await builds.cachedBuild(existing.id))?.id ?? null;
      if (!refresh || pending !== null) {
        /* A rebuild asked for while one is under way: that one is the answer (C30). */
        if (latest !== null) return answer(existing.id, latest, refresh ? { state: "skipped", next_at: null } : undefined);
      }
      if (principal.user === null) return fail("createCase", route, "unauthenticated", messages.refreshUnauthenticated);
      const spent = await this.dayIsSpent();
      if (spent !== null) return spent;
      /* Not rebuilt again within the minimum interval, whatever the header says (hardening B10); checked under the admission lock (ADR 0027). An admin wallet does not wait. */
      const minIntervalMs = this.isAdmin(principal) ? 0 : this.rt.config.live.rebuildMinIntervalMs;
      const rebuilt = await queue.admitRefresh({ kase: existing, userId: principal.user.id, minIntervalMs }, new Date());
      if (rebuilt.skipped) return answer(existing.id, rebuilt.buildId, { state: "skipped", next_at: rebuilt.nextAt === null ? null : isoInstant(rebuilt.nextAt) });
      await bus.publish(rebuilt.change);
      this.kick();
      log.info("rebuild queued", { case_id: existing.id, build_id: rebuilt.build.id, user_id: principal.user.id });
      return answer(existing.id, rebuilt.build.id, { state: "queued", next_at: null });
    }
    /* A new mint: a free analysis for a signed-in wallet with history, while the free week lasts. */
    if (principal.user === null) return fail("createCase", route, "unauthenticated", messages.unauthenticated);
    /* Before the mint check, the history check and the free place: none is spent on a build the day cannot pay for (C29). */
    const spent = await this.dayIsSpent();
    if (spent !== null) return spent;
    /* It must be a token mint on chain (hardening B12): any base58 string used to open a case. Same read the build starts with, so it is cached. */
    const live = this.rt.live;
    if (live !== undefined) {
      let isMint: boolean | null;
      try {
        isMint = await isMintAccount(live.helius, mint, { module: "cases" });
      } catch (error) {
        if (isDayCapRefusal(error)) return this.dailyLimit();
        throw error;
      }
      if (isMint === null) return fail("createCase", route, "chain_unavailable", messages.chainUnavailable);
      if (!isMint) return fail("createCase", route, "invalid_mint", messages.notAMint);
    }
    /* An admin wallet (ADMIN_WALLETS) skips the wallet-history check and the free quota; the daily credit cap still applies. */
    if (this.isAdmin(principal)) {
      const admitted = await queue.admitAdmin({ mint, userId: principal.user.id }, new Date());
      if ("existing" in admitted) {
        const latest = (await queue.pendingBuild(admitted.existing.id)) ?? (await builds.cachedBuild(admitted.existing.id))?.id;
        if (latest !== undefined) return answer(admitted.existing.id, latest);
        return fail("createCase", route, "quota_exhausted", messages.quotaExhausted(queue.config.freeTotal));
      }
      await bus.publish(admitted.change);
      this.kick();
      log.info("admin analysis queued", { case_id: admitted.kase.id, build_id: admitted.build.id, user_id: principal.user.id });
      return answer(admitted.kase.id, admitted.build.id);
    }
    const firstTxBefore = queue.config.walletFirstTxBefore;
    let eligible: Eligibility | null;
    try {
      eligible = await walletEligible(this.rt, principal.user.id, principal.user.wallet, firstTxBefore);
    } catch (error) {
      if (isDayCapRefusal(error)) return this.dailyLimit();
      throw error;
    }
    if (eligible === null) return fail("createCase", route, "history_unavailable", messages.historyUnavailable);
    if (eligible === "no_history") return fail("createCase", route, "wallet_not_eligible", messages.walletNotEligible);
    if (eligible === "too_new" && firstTxBefore !== null) return fail("createCase", route, "wallet_not_eligible", messages.walletTooNew(firstTxBefore));
    /* ADR 0035: the free places taken from this connection count too, not only this wallet's. */
    const ipKey = queue.config.perIp > 0 && ip !== null ? await this.rt.ipKeys.keyOf(ip) : null;
    const admitted = await queue.admitFree({ mint, userId: principal.user.id, ipKey }, new Date());
    if (!admitted.ok) {
      if (admitted.reason === "free_used") return fail("createCase", route, "free_analysis_used", messages.freeAnalysisUsed(queue.config.perWallet));
      if (admitted.reason === "ip_used") return fail("createCase", route, "free_analysis_used", messages.freeUsedOnConnection);
      return fail("createCase", route, "quota_exhausted", admitted.reason === "week_over" ? messages.weekOver : messages.quotaExhausted(queue.config.freeTotal));
    }
    if ("existing" in admitted) {
      const latest = (await queue.pendingBuild(admitted.existing.id)) ?? (await builds.cachedBuild(admitted.existing.id))?.id;
      if (latest !== undefined) return answer(admitted.existing.id, latest);
      return fail("createCase", route, "quota_exhausted", messages.quotaExhausted(queue.config.freeTotal));
    }
    await bus.publish(admitted.change);
    this.kick();
    log.info("free analysis queued", { case_id: admitted.kase.id, build_id: admitted.build.id, user_id: principal.user.id, position: admitted.queue.position ?? 0 });
    return answer(admitted.kase.id, admitted.build.id);
  }

  /**
   * Today's credit cap (DAILY_CREDIT_CAP) is spent: `daily_limit_reached` before the mint check, the
   * history check and the free place, so none is spent on a build whose every read would be refused
   * (C29). It holds for admin wallets too (ADR 0028). A day with some room left still admits: the
   * provider layer refuses each read past the cap, and the module says so in a gap. Null: there is room.
   */
  private async dayIsSpent(now = new Date()): Promise<RouteResult | null> {
    const ledger = this.rt.live?.ledger;
    if (ledger === undefined) return null;
    if ((await ledger.used(dayKey(now))) < this.rt.config.live.dailyCredits) return null;
    return this.dailyLimit(now);
  }

  /** `daily_limit_reached` with `Retry-After` until 00:00 UTC, never "try again in a minute" (C29). */
  private dailyLimit(now = new Date()): RouteResult {
    const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
    const seconds = Math.max(1, Math.ceil((midnight - now.getTime()) / 1000));
    this.rt.log.info("daily credit cap reached: new analysis refused", { retry_after_s: seconds });
    return { ...fail("createCase", "POST /cases", "daily_limit_reached", messages.dailyLimitReached(seconds)), headers: { "retry-after": String(seconds) } };
  }

  /** A signed-in wallet listed in ADMIN_WALLETS. */
  private isAdmin(principal: Principal): boolean {
    return principal.user !== null && this.rt.config.adminWallets.has(principal.user.wallet);
  }

  /** Lets this process's dispatcher, if it runs one, take the new build without waiting for its tick. */
  private kick(): void {
    this.rt.kickDispatchers();
  }

  /** GET /cases/{id}: summary and status per module, for the session's current build. */
  async getCase(sessionId: string, id: string, buildId?: string): Promise<RouteResult> {
    const route = `GET /cases/${id}`;
    const found = await this.currentBuild(sessionId, id, buildId);
    if (found === undefined) return fail("getCase", route, "not_found", messages.noCase(id));
    const { kase, build } = found;
    const { modules } = await this.rt.builds.status(build.id);
    /* Live: while the build waits or builds, its place in the queue (C21). */
    const place = this.rt.config.dataMode === "live" ? await this.rt.queue.state(build.id) : null;
    return ok(
      "getCase",
      route,
      { id: kase.id, mint: kase.mint, input: build.input, opened_at: isoInstant(kase.openedAt), modules, ...(place === null ? {} : { queue: place }) },
      { ...(this.rt.config.dataMode === "live" ? { buildId: build.id } : {}), readAt: build.readAt },
    );
  }

  /** GET /cases/{id}/modules/{module}: the payload, once the module is ready or partial. */
  async getModule(sessionId: string, id: string, module: string, options: { explain?: boolean; buildId?: string } = {}): Promise<RouteResult> {
    const route = `GET /cases/${id}/modules/${module}`;
    const moduleId = moduleIdSchema.safeParse(module);
    const found = await this.currentBuild(sessionId, id, options.buildId);
    if (found === undefined || !moduleId.success) {
      return fail("getModule", route, "not_found", messages.noModule(module, id));
    }
    const { modules } = await this.rt.builds.status(found.build.id);
    const status = modules[moduleId.data];
    if (!SERVED.has(status)) return fail("getModule", route, "module_building", messages.moduleBuilding(module, status));
    const result = await this.rt.builds.result(found.build.id, moduleId.data);
    if (result === undefined) return fail("getModule", route, "module_building", messages.moduleBuilding(module, status));
    const legacyGaps = this.rt.config.dataMode === "live" && result.payload["gaps"] === undefined
      ? { gaps: (await this.rt.builds.gaps(found.build.id)).filter(g => g.module === moduleId.data).map(g => ({ tag: g.tag, text: g.text })) } : {};
    const answer = ok(
      "getModule",
      route,
      { module: moduleId.data, status, ...result.payload, ...legacyGaps },
      /* When the module's sources were read (hardening A7), not when the build started. */
      { sources: result.sources, ...(this.rt.config.dataMode === "live" ? { buildId: found.build.id } : {}), readAt: result.readAt },
    );
    if (options.explain !== true) return answer;
    /* Explain mode: outside the contract, next to the envelope, never inside `data` (C18). */
    return {
      ...answer,
      extra: { fields: { explain: { module: moduleId.data, items: result.explain } }, schema: explainFieldsSchema },
    };
  }

  /** GET /cases/{id}/links/{link_id}: one link of the holders map. */
  async getLink(sessionId: string, id: string, linkId: string): Promise<RouteResult> {
    const route = `GET /cases/${id}/links/${linkId}`;
    const found = await this.currentBuild(sessionId, id);
    if (found === undefined) return fail("getLink", route, "not_found", messages.noCase(id));
    const holders = await this.rt.builds.result(found.build.id, "holders");
    const raw = holders?.payload["links"];
    const links = linkSchema.array().safeParse(raw);
    /* The stored link, not Zod's reordered copy. */
    const index = links.success ? links.data.findIndex(l => l.id === linkId) : -1;
    const link = index >= 0 && Array.isArray(raw) ? (raw[index] as unknown) : undefined;
    if (link === undefined) return fail("getLink", route, "not_found", messages.noLink(linkId));
    return ok("getLink", route, link, { sources: ["indexer"], readAt: found.build.readAt });
  }

  /** GET /cases/{id}/evidence/{evidence_id}: the citable detail and the modules that cite it. */
  async getEvidence(sessionId: string, id: string, evidenceId: string, buildId?: string): Promise<RouteResult> {
    const route = `GET /cases/${id}/evidence/${evidenceId}`;
    const found = await this.currentBuild(sessionId, id, buildId);
    if (found === undefined) return fail("getEvidence", route, "not_found", messages.noCase(id));
    const row = await this.rt.builds.findEvidence(found.kase.id, evidenceId, found.build.id, buildId !== undefined);
    if (row === undefined) return fail("getEvidence", route, "not_found", messages.noEvidence(evidenceId));
    const citing = await this.rt.builds.citingModules(found.build.id, evidenceId);
    return ok(
      "getEvidence",
      route,
      {
        id: row.alias,
        kind: row.kind,
        at: row.at,
        text: row.text,
        ref: row.ref,
        ...(row.movements === undefined ? {} : { movements: row.movements }),
        cited_in: citing.map(m => this.moduleName(m)),
        ...(row.signatures.length > 0 ? { signatures: row.signatures } : {}),
      },
      { sources: [row.kind === "tx" ? "solana-rpc" : "archive"], ...(this.rt.config.dataMode === "live" ? { buildId: found.build.id } : {}), readAt: found.build.readAt },
    );
  }

  async listNotes(sessionId: string, id: string): Promise<RouteResult> {
    const notes = await this.rt.users.listNotes(sessionId, id);
    return ok("listNotes", `GET /cases/${id}/notes`, notes);
  }

  async addNote(sessionId: string, id: string, body: unknown): Promise<RouteResult> {
    const route = `POST /cases/${id}/notes`;
    const value = asText(field(body, "text")).trim();
    if (!value) return fail("addNote", route, "empty_note", messages.emptyNote);
    if (value.length > NOTE_MAX_LENGTH) return fail("addNote", route, "note_too_long", messages.noteTooLong);
    /* Only on a case that exists, and up to a cap per session (hardening B12). */
    if ((await this.rt.builds.findCase(id)) === undefined) return fail("addNote", route, "not_found", messages.noCase(id));
    const max = this.rt.config.limits.notesPerSession;
    if ((await this.rt.users.counts(sessionId, id)).notes >= max) return fail("addNote", route, "limit_reached", messages.notesLimit(max));
    const note = await this.rt.users.addNote(sessionId, id, value);
    return ok("addNote", route, note, { status: 201 });
  }

  async listSnapshots(sessionId: string, id: string): Promise<RouteResult> {
    const snapshots = await this.rt.users.listSnapshots(sessionId, id);
    return ok("listSnapshots", `GET /cases/${id}/snapshots`, snapshots);
  }

  /** POST /cases/{id}/snapshots: freezes the `live` values of the case's current build. */
  async takeSnapshot(sessionId: string, id: string): Promise<RouteResult> {
    const route = `POST /cases/${id}/snapshots`;
    const found = await this.currentBuild(sessionId, id);
    /* Only of a case that exists, and up to a cap per case and session (hardening B12). */
    if (found === undefined) return fail("takeSnapshot", route, "not_found", messages.noCase(id));
    const max = this.rt.config.limits.snapshotsPerCase;
    if ((await this.rt.users.counts(sessionId, id)).snapshots >= max) return fail("takeSnapshot", route, "limit_reached", messages.snapshotsLimit(max));
    const values = await this.liveValues(found.build);
    const snapshot = await this.rt.users.takeSnapshot(sessionId, id, values);
    return ok("takeSnapshot", route, snapshot, { status: 201 });
  }

  /**
   * GET /cases/{id}/share: findings, gaps and sources. Built from the summary only: never notes.
   * Live: the link opens this case's findings on the site the request came from (C27); demo keeps the
   * mock's placeholder, which the parity test compares word for word.
   */
  async getShare(sessionId: string, id: string, site?: Site): Promise<RouteResult> {
    const route = `GET /cases/${id}/share`;
    const found = await this.currentBuild(sessionId, id);
    if (found === undefined) return fail("getShare", route, "not_found", messages.noCase(id));
    const results = await this.rt.builds.results(found.build.id);
    const sources = [...new Set(results.flatMap(r => r.sources))];
    const summary = results.find(r => r.module === "summary")?.payload;
    const data = {
      case_id: id,
      link: this.rt.config.dataMode === "live" && site !== undefined ? shareLink(site, id) : `sniffer.example/case/${id}?view=findings`,
      blocks: summary?.["blocks"] ?? [],
      gaps: summary?.["gaps"] ?? [],
      sources,
    };
    return ok("getShare", route, data, { sources, readAt: found.build.readAt });
  }

  /**
   * GET /recent-cases (C31): cases anyone can open, newest first. Public builds only (a live analysis
   * belongs to no session; the demo case is seeded without one): never an owner, a wallet or a note.
   */
  async listRecentCases(limitParam: unknown, mintParam?: unknown): Promise<RouteResult> {
    const route = "GET /recent-cases";
    const limit = limitParam === undefined || limitParam === "" ? RECENT_CASES_DEFAULT : Number(limitParam);
    if (!Number.isInteger(limit) || limit < 1 || limit > RECENT_CASES_MAX) return fail("listRecentCases", route, "bad_request", messages.badLimit(RECENT_CASES_MAX));
    const mint = mintParam === undefined ? undefined : asText(mintParam).trim();
    if (mint !== undefined && !BASE58_ADDRESS.test(mint)) return fail("listRecentCases", route, "bad_request", messages.invalidMint);
    /* Live: the fictional example case is reached from its own button, never listed as a token someone analyzed. */
    const live = this.rt.config.dataMode === "live";
    const rows = (await this.rt.builds.recentPublicCases(live ? limit + 1 : limit, mint)).filter(row => !live || row.caseId !== this.rt.web.caseId).slice(0, limit);
    const data = rows.map(row => ({
      case_id: row.caseId,
      ...(mint === undefined ? {} : { build_id: row.buildId }),
      mint: row.mint,
      /* An overview that could not read the token names it by its mint and says "not read". */
      name: listText(row.name, [row.mint, NOT_READ]),
      symbol: listText(row.symbol, [NOT_READ]),
      read_at: isoInstant(row.readAt),
      status: row.partial ? ("partial" as const) : ("complete" as const),
    }));
    const newest = rows.reduce<Date | undefined>((latest, row) => (latest === undefined || row.readAt > latest ? row.readAt : latest), undefined);
    return ok("listRecentCases", route, data, { sources: ["case-store"], ...(newest === undefined ? {} : { readAt: newest }) });
  }

  /**
   * GET /launch-survival (C34, ADR 0038): the survival study's latest picture, or a day's. Public and
   * cacheable: a shared link keeps its numbers by its day.
   */
  async getLaunchSurvival(atParam: unknown): Promise<RouteResult> {
    const route = "GET /launch-survival";
    const day = atParam === undefined || atParam === "" ? undefined : String(atParam);
    if (day !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(day)) return fail("getLaunchSurvival", route, "bad_request", messages.badStudyDay);
    const found = await new StudyStore(this.rt.database.db).snapshot(day);
    if (found === undefined) return fail("getLaunchSurvival", route, "not_found", messages.noStudySnapshot(day));
    return ok("getLaunchSurvival", route, found.payload, { sources: ["coingecko", "helius-history"], readAt: found.takenAt, headers: STUDY_CACHE });
  }

  /** GET /launch-survival/tokens (C34): the followed tokens behind a figure, newest first. */
  async listStudyTokens(query: Record<string, unknown>): Promise<RouteResult> {
    const route = "GET /launch-survival/tokens";
    const text = (key: string): string | undefined => (query[key] === undefined || query[key] === "" ? undefined : String(query[key]));
    const limitText = text("limit");
    const limit = limitText === undefined ? STUDY_TOKENS_DEFAULT : Number(limitText);
    if (!Number.isInteger(limit) || limit < 1 || limit > STUDY_TOKENS_MAX) return fail("listStudyTokens", route, "bad_request", messages.badLimit(STUDY_TOKENS_MAX));
    const launchpad = text("launchpad");
    const outcome = text("outcome");
    const deployers = text("deployers");
    const cursorText = text("cursor");
    const cursorMatch = cursorText === undefined ? null : /^(\d{10,16}):([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(cursorText);
    if (
      (launchpad !== undefined && !/^[a-z0-9.-]{1,40}$/.test(launchpad)) ||
      (outcome !== undefined && !(STUDY_OUTCOMES as readonly string[]).includes(outcome)) ||
      (deployers !== undefined && !(DEPLOYER_BUCKETS as readonly string[]).includes(deployers)) ||
      (cursorText !== undefined && cursorMatch === null)
    ) {
      return fail("listStudyTokens", route, "bad_request", messages.badStudyFilter);
    }
    const rows = await new StudyStore(this.rt.database.db).tokens({
      ...(launchpad === undefined ? {} : { launchpad }),
      ...(outcome === undefined ? {} : { outcome: outcome as (typeof STUDY_OUTCOMES)[number] }),
      ...(deployers === undefined ? {} : { deployers: deployers as (typeof DEPLOYER_BUCKETS)[number] }),
      ...(cursorMatch === null ? {} : { cursor: { at: new Date(Number(cursorMatch[1])), mint: cursorMatch[2] ?? "" } }),
      limit,
      from: new Date(`${this.rt.config.study?.from ?? STUDY_DEFAULT_FROM}T00:00:00Z`),
    });
    const page = rows.slice(0, limit);
    const last = page.at(-1);
    const items = page.map(row => ({
      mint: row.mint,
      name: listText(row.name),
      symbol: listText(row.symbol),
      launchpad: row.launchpad,
      created_at: isoInstant(row.createdAt),
      creator: row.creator,
      earlier_launches_7d: row.earlier === null ? null : Number(row.earlier),
      state: row.state === "unlisted" ? ("unlisted" as const) : ("history" as const),
      peak_usd: row.peakUsd,
      peak_at: row.peakAt === null ? null : isoInstant(row.peakAt),
      last_active_at: row.lastActiveAt === null ? null : isoInstant(row.lastActiveAt),
      trading: { d1: row.d1, d7: row.d7, d30: row.d30 },
      graduated: row.graduated,
      path: row.path ?? [],
      pool_url: row.pool === null ? null : `${GECKOTERMINAL_POOL}${row.pool}`,
      case_id: row.caseId,
      source: "coingecko" as const,
      read_at: isoInstant(row.readAt),
    }));
    const newest = page.reduce<Date | undefined>((latest, row) => (latest === undefined || row.readAt > latest ? row.readAt : latest), undefined);
    return ok(
      "listStudyTokens",
      route,
      { items, next_cursor: rows.length > limit && last !== undefined ? `${last.createdAt.getTime()}:${last.mint}` : null },
      { sources: ["coingecko", "helius-history"], ...(newest === undefined ? {} : { readAt: newest }), headers: STUDY_CACHE },
    );
  }

  /**
   * POST /events (C32, ADR 0030): anonymous funnel events of one page load. The session hook gives this
   * route no session (COOKIELESS_WRITES). A text/plain body (navigator.sendBeacon) is read as JSON.
   */
  async recordEvents(body: unknown, now = new Date()): Promise<RouteResult> {
    const route = "POST /events";
    let value: unknown = body;
    if (typeof body === "string") {
      if (body.length > EVENTS_MAX_BYTES) return fail("recordEvents", route, "bad_request", messages.bodyTooLarge(EVENTS_MAX_BYTES));
      try {
        value = JSON.parse(body);
      } catch {
        return fail("recordEvents", route, "bad_request", messages.badEvents);
      }
    }
    const input = eventsInputSchema.safeParse(value);
    if (!input.success) return fail("recordEvents", route, "bad_request", messages.badEvents);
    const accepted = await this.events.record(input.data, now);
    return ok("recordEvents", route, { accepted }, { status: 202 });
  }

  /**
   * POST /whitelist (C40, ADR 0044): an email and a Solana wallet, one row per wallet. A wallet already on
   * the list keeps its row and gets the same answer. The email is never logged.
   */
  async joinWhitelist(body: unknown, now = new Date()): Promise<RouteResult> {
    const route = "POST /whitelist";
    const raw = typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : {};
    const value = {
      email: typeof raw["email"] === "string" ? raw["email"].trim().toLowerCase() : raw["email"],
      wallet: typeof raw["wallet"] === "string" ? raw["wallet"].trim() : raw["wallet"],
    };
    const input = whitelistInputSchema.safeParse(value);
    if (!input.success) {
      const emailBad = input.error.issues.some(issue => issue.path[0] === "email");
      return fail("joinWhitelist", route, "bad_request", emailBad ? messages.badWhitelistEmail : messages.badWhitelistWallet);
    }
    await this.rt.database.db
      .insert(whitelist)
      .values({ wallet: input.data.wallet, email: input.data.email, createdAt: now })
      .onConflictDoNothing({ target: whitelist.wallet });
    return ok("joinWhitelist", route, { joined: true }, { status: 201 });
  }

  /**
   * GET /cases/{id}/signals (C26): the summary's lines (computed with it, from every module's
   * analysis), the modules that failed as lines of what could not be checked, the gist, and whether
   * a module is still on its way. While the summary is not built there are no lines yet.
   */
  async getSignals(sessionId: string, id: string, buildId?: string): Promise<RouteResult> {
    const route = `GET /cases/${id}/signals`;
    const found = await this.currentBuild(sessionId, id, buildId);
    if (found === undefined) return fail("getSignals", route, "not_found", messages.noCase(id));
    const { modules } = await this.rt.builds.status(found.build.id);
    const summary = SERVED.has(modules.summary) ? await this.rt.builds.result(found.build.id, "summary") : undefined;
    const answer = answerOf(summary?.signals ?? [], modules);
    return ok("getSignals", route, answer, { sources: ["derived"], ...(this.rt.config.dataMode === "live" ? { buildId: found.build.id } : {}), readAt: summary?.readAt ?? found.build.readAt });
  }

  async listWatches(sessionId: string): Promise<RouteResult> {
    return ok("listWatches", "GET /watches", await this.rt.users.listWatches(sessionId));
  }

  /** POST /watches, with the mock's checks in the mock's order. */
  async createWatch(sessionId: string, body: unknown): Promise<RouteResult> {
    const route = "POST /watches";
    const kind = watchKindSchema.safeParse(field(body, "kind"));
    const target = asText(field(body, "target")).trim();
    const ruleText = field(body, "rule");
    const ruleId = field(body, "rule_id");
    const params = field(body, "params");
    if (!kind.success) return fail("createWatch", route, "bad_kind", messages.badKind);
    if (!target) return fail("createWatch", route, "empty_target", messages.emptyTarget);
    /* Bounded (hardening B12): a target is a $TICKER, an address or an @account, never a megabyte. */
    const { watchTargetMax, watchesPerSession } = this.rt.config.limits;
    if (target.length > watchTargetMax) return fail("createWatch", route, "target_too_long", messages.targetTooLong(watchTargetMax));
    if ((await this.rt.users.counts(sessionId, "")).watches >= watchesPerSession) return fail("createWatch", route, "limit_reached", messages.watchesLimit(watchesPerSession));
    /* A rule by id and parameters (C06), or one of the texts WATCH_RULES offers for the kind, resolved against the catalog. */
    const byId =
      typeof ruleId === "string"
        ? ruleFromId(kind.data, ruleId, typeof params === "object" && params !== null && !Array.isArray(params) ? paramsOf(params) : {})
        : null;
    if (typeof ruleId === "string" && byId === null) return fail("createWatch", route, "bad_rule", messages.badRule);
    if (byId === null && (typeof ruleText !== "string" || !this.rt.web.watchRules[kind.data].includes(ruleText))) {
      return fail("createWatch", route, "bad_rule", messages.badRule);
    }
    const resolved = byId ?? resolveRule(kind.data, String(ruleText));
    if (resolved === null) return fail("createWatch", route, "bad_rule", messages.badRule);
    const rule = byId === null ? String(ruleText) : byId.label;
    const existing = await this.rt.users.listWatches(sessionId);
    if (existing.some(w => w.target === target && w.rule.includes(rule))) {
      return fail("createWatch", route, "duplicate", messages.duplicate(target));
    }
    const targetRef = await this.rt.users.resolveTarget(kind.data, target);
    /*
     * Live: the cluster rule reads the token's groups, the core of an analysis, so it is only for a
     * mint that already has a case (built with the free quota or, later, a payment; hardening-2).
     */
    if (this.rt.config.dataMode === "live" && resolved.rule_id === CLUSTER_RULE) {
      const mint = targetRef?.mint;
      if (mint === undefined || (await this.rt.builds.findCaseByMint(mint)) === undefined) return fail("createWatch", route, "case_required", messages.caseRequired);
    }
    const watch = await this.rt.users.createWatch(sessionId, { kind: kind.data, target, rule, rules: [resolved], targetRef });
    return ok("createWatch", route, watch, { status: 201 });
  }

  async deleteWatch(sessionId: string, watchId: string): Promise<RouteResult> {
    const route = `DELETE /watches/${watchId}`;
    const deleted = await this.rt.users.deleteWatch(sessionId, watchId);
    if (!deleted) return fail("deleteWatch", route, "not_found", messages.watchGone);
    return ok("deleteWatch", route, { id: watchId });
  }

  async listAlerts(sessionId: string): Promise<RouteResult> {
    return ok("listAlerts", "GET /alerts", await this.rt.users.listAlerts(sessionId));
  }

  async markAlertsSeen(sessionId: string): Promise<RouteResult> {
    await this.rt.users.markAlertsSeen(sessionId);
    return ok("markAlertsSeen", "POST /alerts/seen", { unseen: 0 });
  }

  /** The case and the build this session sees, or undefined when the case does not exist. */
  async currentBuild(sessionId: string, id: string, buildId?: string): Promise<{ kase: { id: string; mint: string; openedAt: Date }; build: BuildRow } | undefined> {
    const kase = await this.rt.builds.findCase(id);
    if (kase === undefined) return undefined;
    if (buildId !== undefined && !z.uuid().safeParse(buildId).success) return undefined;
    const build = buildId === undefined ? await this.rt.builds.currentBuild(kase.id, sessionId) : await this.rt.builds.findBuild(buildId);
    if (build !== undefined && (build.caseId !== kase.id || (build.sessionId !== null && build.sessionId !== sessionId))) return undefined;
    return build === undefined ? undefined : { kase, build };
  }

  private moduleName(id: ModuleId): string {
    return this.rt.web.modules.find(m => m.id === id)?.name ?? id;
  }

  /** `live` of the build's cases module, or of the cached build while this one has not read it yet. */
  private async liveValues(build: BuildRow): Promise<DisplayValues> {
    for (const candidate of [build, await this.rt.builds.cachedBuild(build.caseId)]) {
      if (candidate === undefined) continue;
      const result = await this.rt.builds.result(candidate.id, "cases");
      const live = displayValuesSchema.safeParse(result?.payload["live"]);
      if (live.success) return live.data;
    }
    return {};
  }
}

/** Rule parameters from a request body: strings and finite numbers only. */
function paramsOf(value: object): RuleParams {
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, string | number] => typeof e[1] === "string" || (typeof e[1] === "number" && Number.isFinite(e[1]))));
}
