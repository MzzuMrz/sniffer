import { randomUUID } from "node:crypto";
import pg from "pg";
import { loadConfig } from "../config.js";
import { createHttpApp } from "../http/app.js";
import { SESSION_COOKIE } from "../http/session.js";
import { FixedWalletHistory, type WalletHistory } from "../auth/wallet-history.js";
import type { ModuleSource } from "../demo/demo-source.js";
import type { LogFields } from "../observability/log.js";
import { createRuntime, type Log, type Runtime } from "../runtime.js";

/*
 * Integration harness: a real Postgres and a real Redis (api/docker-compose.yml locally, services in
 * CI). Every test file gets its own database and its own queue prefix, so files run in parallel
 * without seeing each other.
 */

const BASE_DATABASE_URL = process.env["DATABASE_URL"] ?? "postgres://threadline:threadline@127.0.0.1:54329/threadline";
const REDIS_URL = process.env["REDIS_URL"] ?? "redis://127.0.0.1:63799";

const servicesHint = "Start Postgres and Redis first: `pnpm services:up` in api/ (or set DATABASE_URL and REDIS_URL).";

export type TestDatabase = { url: string; drop(): Promise<void> };

/** Creates an empty database for one test file. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const name = `tl_test_${randomUUID().replaceAll("-", "")}`;
  const admin = new pg.Client({ connectionString: BASE_DATABASE_URL });
  try {
    await admin.connect();
  } catch (error) {
    throw new Error(`Cannot reach Postgres at ${BASE_DATABASE_URL}. ${servicesHint}`, { cause: error });
  }
  await admin.query(`create database ${name}`);
  await admin.end();
  const url = new URL(BASE_DATABASE_URL);
  url.pathname = `/${name}`;
  return {
    url: url.toString(),
    async drop() {
      const client = new pg.Client({ connectionString: BASE_DATABASE_URL });
      await client.connect();
      await client.query(`drop database if exists ${name} with (force)`);
      await client.end();
    },
  };
}

/** Log lines a test can assert on. */
export type CapturedLog = Log & { infos: string[]; errors: string[] };

export const captureLog = (): CapturedLog => {
  const infos: string[] = [];
  const errors: string[] = [];
  const line = (message: string, fields?: LogFields) => (fields === undefined ? message : `${message} ${JSON.stringify(fields)}`);
  return { infos, errors, info: (message, fields) => infos.push(line(message, fields)), error: (message, fields) => errors.push(line(message, fields)) };
};

export type TestApi = { url: string; runtime: Runtime; log: CapturedLog; close(): Promise<void> };

export type TestApiOptions = {
  databaseUrl: string;
  /** Shared by restarts of the same API, so queued jobs survive them. Fresh by default. */
  queuePrefix?: string;
  timeScale?: number;
  moduleTimeoutMs?: number;
  workers?: boolean;
  /** Origins allowed to call the API with cookies (the page's origin in the e2e test). */
  corsOrigins?: string[];
  /** More environment (DATA_MODE=live, HELIUS_API_KEY, INTERNAL_DIAGNOSTICS…). */
  env?: Record<string, string>;
  /** The fetch providers use (a fake one simulates Helius down). */
  fetch?: typeof fetch;
  /** Who has earlier transactions (anti-bot rule of the free queue). Every wallet has some by default. */
  walletHistory?: WalletHistory;
  /** Run the queue's dispatcher (live mode). On by default in live mode. */
  dispatcher?: boolean;
  /** The module source (a controlled one for the queue tests). */
  source?: ModuleSource;
};

/** Starts the HTTP app (and the workers) on a random port, as `pnpm start` would. */
export async function startTestApi(options: TestApiOptions): Promise<TestApi> {
  const log = captureLog();
  const config = loadConfig({
    DATABASE_URL: options.databaseUrl,
    REDIS_URL,
    QUEUE_PREFIX: options.queuePrefix ?? `tl-test-${randomUUID()}`,
    DEMO_TIME_SCALE: String(options.timeScale ?? 10),
    MODULE_TIMEOUT_MS: String(options.moduleTimeoutMs ?? 5000),
    PORT: "0",
    /* Rate limits are tested on their own (limits.test.ts); the other tests poll fast. */
    RATE_LIMITS: "false",
    /* Every test client is 127.0.0.1: the cap per connection is tested on its own (anti-sybil.test.ts). */
    FREE_PER_IP: "0",
    LOG_FORMAT: "text",
    QUEUE_TICK_MS: "200",
    ...(options.corsOrigins === undefined ? {} : { CORS_ORIGINS: options.corsOrigins.join(",") }),
    ...options.env,
  });
  let runtime: Runtime;
  try {
    const injected = options.fetch;
    runtime = await createRuntime(config, {
      log,
      walletHistory: options.walletHistory ?? new FixedWalletHistory(new Map(), true),
      ...(options.source === undefined ? {} : { source: options.source }),
      /* A simulated network has no DNS: every host resolves to a public documentation-free address. */
      ...(injected === undefined ? {} : { fetch: injected, resolve: async () => ["93.184.216.34"], connect: () => injected }),
    });
  } catch (error) {
    throw new Error(`Cannot start the API runtime. ${servicesHint}`, { cause: error });
  }
  const workers = options.workers === false ? undefined : runtime.startWorkers();
  if (options.dispatcher ?? config.dataMode === "live") runtime.startDispatcher();
  const app = await createHttpApp(runtime);
  await app.listen(0, "127.0.0.1");
  const url = (await app.getUrl()).replace("[::1]", "127.0.0.1");
  return {
    url,
    runtime,
    log,
    async close() {
      await app.close();
      await workers?.close();
      await runtime.close();
    },
  };
}

export type HttpAnswer = { status: number; body: unknown; headers: Headers };

/** A browser stand-in: keeps the session cookie between calls, like `credentials: "include"`. */
export class HttpSession {
  cookie: string | undefined;
  /** The session's CSRF token, as the API last sent it (hardening B11). */
  csrf: string | undefined;
  /** Send the token on writes, as the web does (false: a forged request, for the CSRF tests). */
  sendCsrf = true;

  /** `headers`: sent on every call (an X-Forwarded-For, to play a client behind the proxy). */
  constructor(
    private readonly baseUrl: string,
    private readonly headers: Record<string, string> = {},
  ) {}

  async call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<HttpAnswer> {
    const writes = method === "POST" || method === "DELETE";
    /* Like the web client: before the first write, GET /auth/me opens the session and hands over its token. */
    if (writes && this.sendCsrf && this.csrf === undefined) await this.call("GET", "/auth/me");
    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        ...(body === undefined ? {} : { "content-type": "application/json" }),
        ...(this.cookie === undefined ? {} : { cookie: this.cookie }),
        ...(writes && this.sendCsrf && this.csrf !== undefined ? { "x-csrf-token": this.csrf } : {}),
        ...this.headers,
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    this.remember(response.headers);
    const text = await response.text();
    return { status: response.status, body: text === "" ? undefined : (JSON.parse(text) as unknown), headers: response.headers };
  }

  /** Reads `GET /cases/{id}/events` until the server closes it. */
  async events(caseId: string, lastEventId?: string): Promise<SseEvent[]> {
    const response = await fetch(`${this.baseUrl}/cases/${caseId}/events`, {
      headers: {
        accept: "text/event-stream",
        ...(this.cookie === undefined ? {} : { cookie: this.cookie }),
        ...(lastEventId === undefined ? {} : { "last-event-id": lastEventId }),
      },
      signal: AbortSignal.timeout(20_000),
    });
    this.remember(response.headers);
    if (response.headers.get("content-type")?.startsWith("text/event-stream") !== true) {
      throw new Error(`not an event stream: ${response.status} ${await response.text()}`);
    }
    return parseSse(await response.text());
  }

  private remember(headers: Headers): void {
    const csrf = headers.get("x-csrf-token");
    for (const cookie of headers.getSetCookie()) {
      /* A new (or cleared) session: the old token is no longer its token. */
      if (cookie.startsWith(`${SESSION_COOKIE}=`)) {
        this.cookie = cookie.split(";")[0];
        this.csrf = undefined;
      }
    }
    if (csrf !== null) this.csrf = csrf;
  }
}

export type SseEvent = { id: string | undefined; event: string; data: unknown };

/** Minimal text/event-stream parser: enough for `id`, `event` and one `data` line per event. */
export function parseSse(text: string): SseEvent[] {
  const events: SseEvent[] = [];
  for (const block of text.split("\n\n")) {
    let id: string | undefined;
    let event = "message";
    let data: string | undefined;
    for (const line of block.split("\n")) {
      if (line.startsWith("id: ")) id = line.slice(4);
      else if (line.startsWith("event: ")) event = line.slice(7);
      else if (line.startsWith("data: ")) data = line.slice(6);
    }
    if (data !== undefined) events.push({ id, event, data: JSON.parse(data) as unknown });
  }
  return events;
}

/** Polls GET /cases/{id} until every module is ready, partial or failed. */
export async function waitUntilBuilt(session: HttpSession, caseId: string, timeoutMs = 15_000): Promise<Record<string, string>> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const answer = await session.call("GET", `/cases/${caseId}`);
    const modules = (answer.body as { data?: { modules?: Record<string, string> } }).data?.modules ?? {};
    const values = Object.values(modules);
    if (values.length > 0 && values.every(s => s === "ready" || s === "partial" || s === "failed")) return modules;
    if (Date.now() > deadline) throw new Error(`case ${caseId} did not finish building: ${JSON.stringify(modules)}`);
    await new Promise(resolve => setTimeout(resolve, 50));
  }
}
