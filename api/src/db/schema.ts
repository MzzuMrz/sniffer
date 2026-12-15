import type { ExplainItem } from "../presenters/explain.js";
import type { Signal } from "../signals/derive.js";

/** A link or a finding a module shows, with what backs it: evidence aliases and gap ids (R0). */
export type Claim = { kind: "link" | "finding"; id: string; evidence: string[]; gaps: string[] };
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  bigserial,
  boolean,
  check,
  doublePrecision,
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

/**
 * A visitor, identified by the `tl_sid` cookie. Anonymous until it signs in with a wallet (ADR
 * 0022); then `user_id` names the user, and what it owns lives under the user's data session.
 */
export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  createdAt: instant("created_at").notNull().defaultNow(),
  userId: uuid("user_id").references((): AnyPgColumn => users.id, { onDelete: "cascade" }),
  /** The token every POST and DELETE of this session sends in x-csrf-token (hardening B11, ADR 0011). */
  csrfToken: text("csrf_token").notNull().default(sql`replace(gen_random_uuid()::text, '-', '')`),
  /**
   * When the cookie stops naming this session (hardening B11). Anonymous sessions: 30 days after
   * their last use; signed-in ones: SESSION_MAX_AGE_S after sign-in. Null: a user's data session,
   * which no cookie names and never expires.
   */
  expiresAt: instant("expires_at").default(sql`now() + interval '30 days'`),
});

/**
 * A user: a wallet that signed in by signing a message (never a transaction). `data_session_id` is
 * the session whose notes, snapshots, watches and alerts are the user's, whatever cookie they use.
 * `has_history`: whether the wallet had at least one transaction when it was checked (anti-bot).
 * `first_tx_at`: when its first transaction landed (ADR 0035); it never changes once read.
 */
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  wallet: text("wallet").notNull().unique(),
  dataSessionId: uuid("data_session_id").notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
  lastSignInAt: instant("last_sign_in_at").notNull().defaultNow(),
  hasHistory: boolean("has_history"),
  historyCheckedAt: instant("history_checked_at"),
  firstTxAt: instant("first_tx_at"),
});

/** A sign-in challenge: one use, short-lived, bound to the session that asked for it. */
export const authNonces = pgTable("auth_nonces", {
  nonce: text("nonce").primaryKey(),
  sessionId: uuid("session_id")
    .notNull()
    .references(() => sessions.id, { onDelete: "cascade" }),
  wallet: text("wallet").notNull(),
  message: text("message").notNull(),
  issuedAt: instant("issued_at").notNull(),
  expiresAt: instant("expires_at").notNull(),
  usedAt: instant("used_at"),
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
    /** Live mode: read every source again instead of serving answers from the cache ("bajo demanda"). */
    refresh: boolean("refresh").notNull().default(false),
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
    /**
     * The golden rule in the database (R0, backlog 3-05): every link and finding the module shows,
     * with its evidence and its gaps. The repository refuses one with neither, and so does this
     * CHECK if the repository is skipped.
     */
    claims: jsonb("claims").$type<Claim[]>().notNull().default([]),
    /* The case in short (C26, ADR 0029), with the summary: every line with its evidence, or a line about what is missing. */
    signals: jsonb("signals").$type<Signal[]>().notNull().default([]),
  },
  table => [
    check("module_results_golden_rule", sql`not jsonb_path_exists(${table.claims}, '$[*] ? (@.evidence.size() == 0 && @.gaps.size() == 0)')`),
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
    /* The full signatures behind a tx evidence (C02): what an explorer opens. Empty for social evidence and older rows. */
    signatures: jsonb("signatures").$type<string[]>().notNull().default([]),
  },
  table => [
    primaryKey({ columns: [table.caseId, table.alias] }),
    check("evidence_kind_check", sql.raw(`${table.kind.name} in ('tx','social')`)),
  ],
);

/** Which module of which build cites which evidence. Feeds `cited_in`. */
/** Immutable interpretation of an alias inside one build. */
export const buildEvidence = pgTable("build_evidence", {
  buildId: uuid("build_id").notNull().references(() => builds.id, { onDelete: "cascade" }),
  caseId: text("case_id").notNull().references(() => cases.id, { onDelete: "cascade" }),
  alias: text("alias").notNull(),
  kind: text("kind").$type<"tx" | "social">().notNull(),
  at: text("at").notNull(),
  text: text("text").notNull(),
  ref: text("ref").notNull(),
  signatures: jsonb("signatures").$type<string[]>().notNull(),
  movements: jsonb("movements").$type<(import("../domain/facts.js").MoveFact & { signature: string })[]>().notNull(),
}, table => [primaryKey({ columns: [table.buildId, table.alias] })]);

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
    /** What the target is, complete (contract-changes.md C06): an address, a mint, a handle; null if it could not be resolved. */
    targetRef: jsonb("target_ref").$type<{ address?: string; mint?: string; handle?: string }>(),
    /** The rules by id with their parameters (C06), resolved from `rule` or given. */
    rules: jsonb("rules").$type<{ rule_id: string; params: Record<string, string | number>; label: string }[]>().notNull().default([]),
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
    /* Phase 3, written by the watch service (ADR 0021; contract-changes.md C10). */
    watchPublicId: text("watch_public_id"),
    ruleId: text("rule_id"),
    /** One event fires one alert per session: `<rule>|<target>|<event>`. */
    dedupKey: text("dedup_key"),
    /** When the event happened (block time, capture time, read time). */
    eventAt: instant("event_at"),
    /** When the watch service received it (the webhook, the job's read). */
    receivedAt: instant("received_at"),
    /** What proves it: transactions, captures or reads, with their source. */
    evidence: jsonb("evidence").$type<({ kind: "tx"; signature: string } | { kind: "capture"; url: string; captured_at: string } | { kind: "read"; source: string; read_at: string })[]>(),
    /** Why there is no evidence, when there is none. */
    gap: text("gap"),
  },
  table => [
    unique("alerts_public_id_unique").on(table.sessionId, table.publicId),
    unique("alerts_dedup_unique").on(table.sessionId, table.dedupKey),
    /* The golden rule (R0): an alert carries evidence (its own, or the case's aliases) or says why it has none. */
    check(
      "alerts_golden_rule",
      sql`(${table.evidence} is not null and jsonb_array_length(${table.evidence}) > 0) or (${table.ev} is not null and jsonb_array_length(${table.ev}) > 0) or (${table.gap} is not null and length(${table.gap}) > 0)`,
    ),
  ],
);

/** Every webhook transaction the watch service received, once per signature (a redelivery is ignored). */
export const webhookEvents = pgTable("webhook_events", {
  id: bigserial("id", { mode: "number" }).primaryKey(),
  signature: text("signature").notNull().unique(),
  receivedAt: instant("received_at").notNull(),
  payload: jsonb("payload").notNull(),
  processedAt: instant("processed_at"),
});

/** What the watch service remembers between runs: the registered webhook, the last capture seen, the last group shares. */
export const watchState = pgTable("watch_state", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: instant("updated_at").notNull().defaultNow(),
});

/* ---- phase 1: live data ------------------------------------------------------------------------ */

/**
 * The evidence store of raw answers (phase 1, point 4): every provider answer that supports a datum,
 * with its source, its query (without secrets), when it was fetched and the hash of its body. One row
 * per (query, body): asking again and getting the same answer only moves `last_fetched_at`. It is
 * also the cache: a query answered within its TTL is served from here.
 */
export const rawResponses = pgTable(
  "raw_responses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    provider: text("provider").notNull(),
    endpoint: text("endpoint").notNull(),
    query: jsonb("query").notNull(),
    queryHash: text("query_hash").notNull(),
    /* `json`, not `jsonb`: stored exactly as it came, key order included. */
    body: json("body").notNull(),
    bodyHash: text("body_hash").notNull(),
    bytes: integer("bytes").notNull(),
    firstFetchedAt: instant("first_fetched_at").notNull(),
    lastFetchedAt: instant("last_fetched_at").notNull(),
  },
  table => [
    unique("raw_responses_query_body_unique").on(table.queryHash, table.bodyHash),
    index("raw_responses_query_idx").on(table.queryHash, table.lastFetchedAt),
  ],
);

/** Every request to a provider: who it was for, what it cost, how long it took, whether it hit the cache. */
export const providerCalls = pgTable(
  "provider_calls",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    at: instant("at").notNull(),
    provider: text("provider").notNull(),
    endpoint: text("endpoint").notNull(),
    caseId: text("case_id"),
    buildId: uuid("build_id"),
    module: text("module"),
    credits: integer("credits").notNull(),
    /** US dollars, for providers that bill per item (X); null for the others. */
    costUsd: doublePrecision("cost_usd"),
    ms: integer("ms").notNull(),
    outcome: text("outcome").notNull(),
    cached: boolean("cached").notNull(),
    attempts: integer("attempts").notNull(),
    rawId: uuid("raw_id"),
    /* A job that is not a case's build (the survival study, ADR 0038): its own daily caps count these. */
    job: text("job"),
  },
  table => [index("provider_calls_build_idx").on(table.buildId), index("provider_calls_case_idx").on(table.caseId), index("provider_calls_job_idx").on(table.job, table.at)],
);

/** The alias each piece of evidence has in a case (ADR 0013): stable across builds. */
export const caseEvidence = pgTable(
  "case_evidence",
  {
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    alias: text("alias").notNull(),
    key: text("key").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  table => [primaryKey({ columns: [table.caseId, table.alias] }), unique("case_evidence_key_unique").on(table.caseId, table.key)],
);

/** The raw answers behind each piece of evidence of a case. */
export const evidenceRaw = pgTable(
  "evidence_raw",
  {
    caseId: text("case_id").notNull(),
    alias: text("alias").notNull(),
    rawId: uuid("raw_id")
      .notNull()
      .references(() => rawResponses.id),
  },
  table => [primaryKey({ columns: [table.caseId, table.alias, table.rawId] })],
);

/**
 * The analysis queue (ADR 0023): every live build waits here for one of the build slots (5 at a
 * time). `free` entries spend the free week's quota, FREE_PER_WALLET per user (one by default;
 * counted under the admission lock, AnalysisQueue.admitFree); a refresh on demand is an entry
 * without quota. FIFO by `id`. `ip_key`: on a free entry, an HMAC of the client's IP (ADR 0035),
 * never the IP itself; it caps free analyses per connection.
 */
export const analysisQueue = pgTable(
  "analysis_queue",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    caseId: text("case_id")
      .notNull()
      .references(() => cases.id),
    buildId: uuid("build_id")
      .notNull()
      .unique()
      .references(() => builds.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    free: boolean("free").notNull(),
    ipKey: text("ip_key"),
    state: text("state").notNull().default("waiting"),
    enqueuedAt: instant("enqueued_at").notNull().defaultNow(),
    startedAt: instant("started_at"),
    finishedAt: instant("finished_at"),
  },
  table => [
    check("analysis_queue_state_check", sql.raw(`${table.state.name} in ('waiting','building','done')`)),
    index("analysis_queue_free_user_idx").on(table.userId).where(sql`${table.free} and ${table.userId} is not null`),
    index("analysis_queue_state_idx").on(table.state, table.id),
    index("analysis_queue_free_ip_idx").on(table.ipKey).where(sql`${table.free} and ${table.ipKey} is not null`),
  ],
);

/**
 * Keys the server makes for itself once and every replica shares (ADR 0035): `ip_hmac` keys the
 * HMAC of client IPs in `analysis_queue.ip_key`. Never sent anywhere, never logged.
 */
export const serverKeys = pgTable("server_keys", {
  name: text("name").primaryKey(),
  value: text("value").notNull(),
  createdAt: instant("created_at").notNull().defaultNow(),
});

/** The funnel steps of `events.name`: the same list as EVENT_NAMES in src/contract/public.ts (events.test.ts checks it). */
export const EVENT_NAMES_SQL =
  "'gate_viewed','example_opened','contract_submitted','case_requested','case_opened','case_built','wallet_prompted','wallet_signed','wallet_failed','module_opened','signal_opened','share_opened','link_copied','pdf_exported','watch_added','rebuild_requested','recent_case_opened','error_shown'";

/**
 * The whitelist (ADR 0044, contract-changes.md C40): one row per wallet, with the email it was left with
 * (trimmed, lowercased). A wallet asked for again keeps its first row. Personal data: never logged, never
 * served back over the API.
 */
export const whitelist = pgTable(
  "whitelist",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    wallet: text("wallet").notNull().unique(),
    email: text("email").notNull(),
    createdAt: instant("created_at").notNull().defaultNow(),
  },
  table => [
    check("whitelist_email_check", sql.raw(`char_length(${table.email.name}) between 3 and 254 and ${table.email.name} = lower(${table.email.name})`)),
    check("whitelist_wallet_check", sql.raw(`${table.wallet.name} ~ '^[1-9A-HJ-NP-Za-km-z]{32,44}$'`)),
  ],
);

/**
 * Anonymous funnel events (ADR 0030, contract-changes.md C32): a step of the funnel, when, and a
 * random id of one page load that the page keeps only in memory. Nothing that names a person or a
 * token: no IP, user agent, session, wallet, case id or mint. Purged after EVENTS_RETENTION_DAYS.
 */
export const events = pgTable(
  "events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    at: instant("at").notNull().defaultNow(),
    name: text("name").notNull(),
    visit: text("visit").notNull(),
    mode: text("mode").notNull(),
    props: jsonb("props").$type<Record<string, string | number | boolean>>().notNull().default({}),
  },
  table => [
    check("events_name_check", sql.raw(`${table.name.name} in (${EVENT_NAMES_SQL})`)),
    check("events_mode_check", sql.raw(`${table.mode.name} in ('demo','live')`)),
    index("events_at_idx").on(table.at),
  ],
);

/**
 * Cross-case memory (ADR 0032): what an address was in a case Sniffer analyzed, with the
 * transaction that shows it. Facts with their signature, never conclusions: "this address created
 * that token", "this address funded the creator of that token". A later case that meets the address
 * cites the earlier transaction. Labeled accounts (services, pools, programs) are never recorded.
 */
export const OBSERVATION_ROLES = ["creator", "creator_funder", "group_member", "group_funder"] as const;
export type ObservationRole = (typeof OBSERVATION_ROLES)[number];
export const addressObservations = pgTable(
  "address_observations",
  {
    address: text("address").notNull(),
    caseId: text("case_id").notNull(),
    role: text("role").$type<ObservationRole>().notNull(),
    mint: text("mint").notNull(),
    /* The token's own symbol at the time: third-party text, as the case showed it. */
    symbol: text("symbol").notNull(),
    signature: text("signature").notNull(),
    at: instant("at").notNull(),
    source: text("source").notNull(),
    readAt: instant("read_at").notNull(),
    recordedAt: instant("recorded_at").notNull().defaultNow(),
  },
  table => [
    primaryKey({ columns: [table.address, table.caseId, table.role] }),
    check("address_observations_role_check", sql.raw(`${table.role.name} in (${OBSERVATION_ROLES.map(r => `'${r}'`).join(",")})`)),
    index("address_observations_address_idx").on(table.address),
  ],
);

/*
 * The launch survival study (ADR 0038). Derived values only, each with its source and when it was read:
 * no raw answer is kept here (CoinGecko's raw answers go after 24 h with the rest).
 */

/** A launch the study counted: every pump.fun create read on chain, and the pools megafilter listed young. */
export const studyLaunches = pgTable(
  "study_launches",
  {
    mint: text("mint").primaryKey(),
    /* Launchpad id: "pump.fun" or CoinGecko's dex id (`meteora-dbc`, `letsbonk-fun`, …). */
    launchpad: text("launchpad").notNull(),
    /* `chain`: counted from the creations on chain. `listed`: a pool CoinGecko listed while young. */
    cohort: text("cohort").$type<"chain" | "listed">().notNull(),
    createdAt: instant("created_at").notNull(),
    /* The account that signed the create (pump.fun); null when the cohort does not say. */
    creator: text("creator"),
    signature: text("signature"),
    /* Pools to read: a pump.fun curve and its canonical pool, or the pool megafilter listed. */
    pools: jsonb("pools").$type<string[]>().notNull(),
    name: text("name"),
    symbol: text("symbol"),
    sampled: boolean("sampled").notNull(),
    source: text("source").notNull(),
    discoveredAt: instant("discovered_at").notNull(),
  },
  table => [
    check("study_launches_cohort_check", sql`${table.cohort} in ('chain','listed')`),
    index("study_launches_pad_created_idx").on(table.launchpad, table.createdAt),
    index("study_launches_creator_idx").on(table.creator, table.createdAt),
  ],
);

/** What the study read of a followed launch's market (ADR 0038), replaced at each read. */
export const studyOutcomes = pgTable(
  "study_outcomes",
  {
    mint: text("mint")
      .primaryKey()
      .references(() => studyLaunches.mint, { onDelete: "cascade" }),
    /* `history`: candles read (maybe none). `unlisted`: CoinGecko lists no pool for it. `failed`: the read failed. */
    state: text("state").$type<"history" | "unlisted" | "failed">().notNull(),
    readAt: instant("read_at").notNull(),
    ageDays: doublePrecision("age_days").notNull(),
    peakUsd: text("peak_usd"),
    peakAt: instant("peak_at"),
    nowUsd: text("now_usd"),
    lastActiveAt: instant("last_active_at"),
    activeDays: integer("active_days"),
    tradingD1: boolean("trading_d1"),
    tradingD7: boolean("trading_d7"),
    tradingD30: boolean("trading_d30"),
    graduated: boolean("graduated"),
    path: jsonb("path").$type<[number, number][]>(),
    pool: text("pool"),
    source: text("source").notNull(),
    reads: integer("reads").notNull().default(1),
    /* When to read it again (the next of 1, 7 and 30 days of age); null once its 30 days were read. */
    nextReadAt: instant("next_read_at"),
  },
  table => [check("study_outcomes_state_check", sql`${table.state} in ('history','unlisted','failed')`), index("study_outcomes_next_idx").on(table.nextReadAt)],
);

/** How many launches a launchpad had in a UTC hour, and where the count comes from. */
export const studyHours = pgTable(
  "study_hours",
  {
    launchpad: text("launchpad").notNull(),
    hour: instant("hour").notNull(),
    launched: integer("launched").notNull(),
    source: text("source").notNull(),
    readAt: instant("read_at").notNull(),
  },
  table => [primaryKey({ columns: [table.launchpad, table.hour] })],
);

/** A dated picture of the study (rule 5: never overwritten; an UPDATE fails, see the migration). */
export const studySnapshots = pgTable(
  "study_snapshots",
  {
    seq: bigserial("seq", { mode: "number" }).primaryKey(),
    takenAt: instant("taken_at").notNull(),
    day: text("day").notNull(),
    methodVersion: text("method_version").notNull(),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
  },
  table => [index("study_snapshots_day_idx").on(table.day, table.takenAt)],
);
