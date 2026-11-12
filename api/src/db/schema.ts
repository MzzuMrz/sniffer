import type { ExplainItem } from "../presenters/explain.js";
import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  foreignKey,
  index,
  integer,
  json,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Storage for the demo API. The structure is the real one (sessions, cases, builds, one run per
 * module, results, gaps, evidence and everything the user owns); only the module payloads come from
 * the demo source. Payloads are stored as the contract shape (jsonb) until the domain model of
 * docs/backend/domain-model.md replaces them (stages 6 to 8).
 */

const instant = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

const MODULE_IDS = "'overview','holders','security','deployer','funding','social','summary','watchlists','cases'";
const MODULE_STATUSES = "'queued','building','ready','partial','failed'";

/** An anonymous visitor, identified by the `tl_sid` cookie. Auth replaces this in stage 9. */
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: instant("created_at").notNull().defaultNow(),
});

/** A case: one token. The demo has a single one, 0142. */
export const cases = pgTable("cases", {
  id: text("id").primaryKey(),
  mint: text("mint").notNull(),
  openedAt: instant("opened_at").notNull(),
});

/**
 * One build of a case: what POST /cases starts. `session_id` is null for the cached build that is
 * served before anyone builds. `seq` grows with every status change and is the SSE event id.
 */
export const builds = pgTable(
  "builds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "cascade" }),
    input: text("input").notNull(),
    readAt: instant("read_at").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
    faults: jsonb("faults").$type<Record<string, string>>().notNull().default({}),
    seq: integer("seq").notNull().default(0),
  },
  table => [index("builds_case_session_idx").on(table.caseId, table.sessionId, table.createdAt)],
);

/** Status of one module inside one build. */
export const moduleRuns = pgTable(
  "module_runs",
  {
    buildId: uuid("build_id")
      .notNull()
      .references(() => builds.id, { onDelete: "cascade" }),
    module: text("module").notNull(),
    status: text("status").notNull(),
    updatedAt: instant("updated_at").notNull().defaultNow(),
  },
  table => [
    primaryKey({ columns: [table.buildId, table.module] }),
    check("module_runs_module_check", sql.raw(`${table.module.name} in (${MODULE_IDS})`)),
    check("module_runs_status_check", sql.raw(`${table.status.name} in (${MODULE_STATUSES})`)),
  ],
);

/**
 * Every status change of a build, in order: the stream replays them, so a client that connects late
 * (or reconnects with Last-Event-ID) still gets each change, as `onStatus` does in the mock.
 */
export const buildEvents = pgTable(
  "build_events",
  {
    buildId: uuid("build_id")
      .notNull()
      .references(() => builds.id, { onDelete: "cascade" }),
    seq: integer("seq").notNull(),
    /* `json` keeps the module order of the map. */
    modules: json("modules").$type<Record<string, string>>().notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  table => [primaryKey({ columns: [table.buildId, table.seq] })],
);

/** What a module produced: the payload in contract shape, its sources and when they were read. */
export const moduleResults = pgTable(
  "module_results",
  {
    buildId: uuid("build_id").notNull(),
    module: text("module").notNull(),
    /* `json`, not `jsonb`: jsonb reorders keys, and the front draws `nodes` and lists `live` in key order. */
    payload: json("payload").$type<Record<string, unknown>>().notNull(),
    sources: jsonb("sources").$type<string[]>().notNull(),
    readAt: instant("read_at").notNull(),
    /* Explain mode (?explain=1): rule, facts and thresholds behind what the payload shows. */
    explain: jsonb("explain").$type<ExplainItem[]>().notNull().default([]),
  },
  table => [
    primaryKey({ columns: [table.buildId, table.module] }),
    foreignKey({ columns: [table.buildId, table.module], foreignColumns: [moduleRuns.buildId, moduleRuns.module] })
      .onDelete("cascade"),
  ],
);

/**
 * Why a module is partial or failed (rule 4): a source that did not answer, a fault. Persisted even
 * when the contract has no field to show it yet.
 */
export const moduleGaps = pgTable(
  "module_gaps",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    buildId: uuid("build_id").notNull(),
    module: text("module").notNull(),
    tag: text("tag").notNull(),
    text: text("text").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  table => [
    foreignKey({ columns: [table.buildId, table.module], foreignColumns: [moduleRuns.buildId, moduleRuns.module] })
      .onDelete("cascade"),
    check("module_gaps_text_check", sql.raw(`length(${table.text.name}) > 0`)),
  ],
);

/** The case's evidence, by alias (E-04, S-01). */
export const evidence = pgTable(
  "evidence",
  {
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    alias: text("alias").notNull(),
    kind: text("kind").notNull(),
    at: text("at").notNull(),
    text: text("text").notNull(),
    ref: text("ref").notNull(),
  },
  table => [
    primaryKey({ columns: [table.caseId, table.alias] }),
    check("evidence_kind_check", sql.raw(`${table.kind.name} in ('tx','social')`)),
  ],
);

/** Which module of which build cites which evidence. Feeds `cited_in`. */
export const evidenceCitations = pgTable(
  "evidence_citations",
  {
    buildId: uuid("build_id").notNull(),
    module: text("module").notNull(),
    alias: text("alias").notNull(),
  },
  table => [
    primaryKey({ columns: [table.buildId, table.module, table.alias] }),
    foreignKey({ columns: [table.buildId, table.module], foreignColumns: [moduleRuns.buildId, moduleRuns.module] })
      .onDelete("cascade"),
  ],
);

/** A private note of one session on one case. Never part of the share view. */
export const notes = pgTable(
  "notes",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    at: instant("at").notNull(),
    text: text("text").notNull(),
    ev: jsonb("ev").$type<string[]>().notNull().default([]),
  },
  table => [
    index("notes_session_case_idx").on(table.sessionId, table.caseId, table.seq),
    check("notes_text_check", sql.raw(`length(${table.text.name}) between 1 and 1000`)),
  ],
);

/** Values of a case frozen at a moment. Rows are never updated (trigger in the migration). */
export const snapshots = pgTable(
  "snapshots",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    caseId: text("case_id").notNull(),
    publicId: text("public_id").notNull(),
    takenAt: instant("taken_at").notNull(),
    by: text("by").notNull(),
    /* `json` keeps the order of the labels, which is the order of the rows on screen. */
    values: json("values").$type<Record<string, string>>().notNull(),
  },
  table => [unique("snapshots_public_id_unique").on(table.sessionId, table.caseId, table.publicId)],
);

/** A watch rule of one session. */
export const watches = pgTable(
  "watches",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    publicId: text("public_id").notNull(),
    kind: text("kind").notNull(),
    target: text("target").notNull(),
    rule: text("rule").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  table => [
    unique("watches_public_id_unique").on(table.sessionId, table.publicId),
    check("watches_kind_check", sql.raw(`${table.kind.name} in ('token','wallet','account')`)),
  ],
);

/** An alert of one session. `ev` is null when the alert carries no evidence key at all. */
export const alerts = pgTable(
  "alerts",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    publicId: text("public_id").notNull(),
    firedAt: instant("fired_at").notNull(),
    text: text("text").notNull(),
    ev: jsonb("ev").$type<string[]>(),
    seen: boolean("seen").notNull().default(false),
  },
  table => [unique("alerts_public_id_unique").on(table.sessionId, table.publicId)],
);
