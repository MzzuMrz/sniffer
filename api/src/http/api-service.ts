import { resolveRule, ruleFromId, type RuleParams } from "../watch/catalog.js";
import { z } from "zod";
import { moduleExplainSchema } from "../presenters/index.js";
import {
  BASE58_ADDRESS,
  displayValuesSchema,
  NOTE_MAX_LENGTH,
  linkSchema,
  moduleIdSchema,
  watchKindSchema,
  type DisplayValues,
  type ModuleId,
} from "../contract/index.js";
import { parseDemoFaults } from "../demo/demo-source.js";
import type { Runtime } from "../runtime.js";
import type { BuildRow } from "../store/build-store.js";
import { isoInstant } from "../store/time.js";
import { fail, messages, ok, type RouteResult } from "./envelope.js";

const SERVED = new Set(["ready", "partial"]);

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
  constructor(private readonly rt: Runtime) {}

  /** POST /cases. Any valid mint opens the demo case; `demo` says so. */
  async createCase(
    sessionId: string,
    body: unknown,
    faultHeader: string | string[] | undefined,
    options: { refresh?: boolean } = {},
  ): Promise<RouteResult> {
    const route = "POST /cases";
    const value = asText(field(body, "mint")).trim();
    if (!BASE58_ADDRESS.test(value)) return fail("createCase", route, "invalid_mint", messages.invalidMint);
    const { web, builds, queues, bus, log, config } = this.rt;
    const { faults, ignored } = parseDemoFaults(faultHeader);
    if (ignored.length > 0) log.info(`x-demo-fault entries ignored: ${ignored.join(", ")}`);

    let caseId = web.caseId;
    let buildSession: string | null = sessionId;
    if (config.dataMode === "live") {
      /* Live: one case per mint, builds shared by every session. A build younger than the price
         freshness (1 min) is reopened from the database instead of read again. */
      const kase = await builds.openLiveCase(value);
      caseId = kase.id;
      buildSession = null;
      const latest = await builds.cachedBuild(kase.id);
      if (latest !== undefined && options.refresh !== true && Object.keys(faults).length === 0 && Date.now() - latest.createdAt.getTime() < config.live.cacheMarketTtlMs) {
        const { modules } = await builds.status(latest.id);
        return ok("createCase", route, { case_id: kase.id, mint: value, demo: false, modules }, { status: 201 });
      }
    }

    const { build, change } = await builds.createBuild({ caseId, sessionId: buildSession, mint: value, faults, refresh: options.refresh === true });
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
    return ok(
      "createCase",
      route,
      { case_id: build.caseId, mint: value, demo: config.dataMode === "demo" && value !== web.mint, modules: change.modules },
      { status: 201 },
    );
  }

  /** GET /cases/{id}: summary and status per module, for the session's current build. */
  async getCase(sessionId: string, id: string): Promise<RouteResult> {
    const route = `GET /cases/${id}`;
    const found = await this.currentBuild(sessionId, id);
    if (found === undefined) return fail("getCase", route, "not_found", messages.noCase(id));
    const { kase, build } = found;
    const { modules } = await this.rt.builds.status(build.id);
    return ok(
      "getCase",
      route,
      { id: kase.id, mint: kase.mint, input: build.input, opened_at: isoInstant(kase.openedAt), modules },
      { readAt: build.readAt },
    );
  }

  /** GET /cases/{id}/modules/{module}: the payload, once the module is ready or partial. */
  async getModule(sessionId: string, id: string, module: string, options: { explain?: boolean } = {}): Promise<RouteResult> {
    const route = `GET /cases/${id}/modules/${module}`;
    const moduleId = moduleIdSchema.safeParse(module);
    const found = await this.currentBuild(sessionId, id);
    if (found === undefined || !moduleId.success) {
      return fail("getModule", route, "not_found", messages.noModule(module, id));
    }
    const { modules } = await this.rt.builds.status(found.build.id);
    const status = modules[moduleId.data];
    if (!SERVED.has(status)) return fail("getModule", route, "module_building", messages.moduleBuilding(module, status));
    const result = await this.rt.builds.result(found.build.id, moduleId.data);
    if (result === undefined) return fail("getModule", route, "module_building", messages.moduleBuilding(module, status));
    const answer = ok(
      "getModule",
      route,
      { module: moduleId.data, status, ...result.payload },
      { sources: result.sources, readAt: found.build.readAt },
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
  async getEvidence(sessionId: string, id: string, evidenceId: string): Promise<RouteResult> {
    const route = `GET /cases/${id}/evidence/${evidenceId}`;
    const found = await this.currentBuild(sessionId, id);
    if (found === undefined) return fail("getEvidence", route, "not_found", messages.noCase(id));
    const row = await this.rt.builds.findEvidence(found.kase.id, evidenceId);
    if (row === undefined) return fail("getEvidence", route, "not_found", messages.noEvidence(evidenceId));
    const citing = await this.rt.builds.citingModules(found.build.id, evidenceId);
    return ok(
      "getEvidence",
      route,
      { id: row.alias, kind: row.kind, at: row.at, text: row.text, ref: row.ref, cited_in: citing.map(m => this.moduleName(m)) },
      { sources: [row.kind === "tx" ? "solana-rpc" : "archive"], readAt: found.build.readAt },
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
    const values = found === undefined ? {} : await this.liveValues(found.build);
    const snapshot = await this.rt.users.takeSnapshot(sessionId, id, values);
    return ok("takeSnapshot", route, snapshot, { status: 201 });
  }

  /** GET /cases/{id}/share: findings, gaps and sources. Built from the summary only: never notes. */
  async getShare(sessionId: string, id: string): Promise<RouteResult> {
    const route = `GET /cases/${id}/share`;
    const found = await this.currentBuild(sessionId, id);
    if (found === undefined) return fail("getShare", route, "not_found", messages.noCase(id));
    const results = await this.rt.builds.results(found.build.id);
    const sources = [...new Set(results.flatMap(r => r.sources))];
    const summary = results.find(r => r.module === "summary")?.payload;
    const data = {
      case_id: id,
      link: `threadline.example/case/${id}?view=findings`,
      blocks: summary?.["blocks"] ?? [],
      gaps: summary?.["gaps"] ?? [],
      sources,
    };
    return ok("getShare", route, data, { sources, readAt: found.build.readAt });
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
  async currentBuild(sessionId: string, id: string): Promise<{ kase: { id: string; mint: string; openedAt: Date }; build: BuildRow } | undefined> {
    const kase = await this.rt.builds.findCase(id);
    if (kase === undefined) return undefined;
    const build = await this.rt.builds.currentBuild(kase.id, sessionId);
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
