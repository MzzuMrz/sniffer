import { DEMO_ALERT_GAP } from "../store/user-store.js";
import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import vm from "node:vm";
import { EventSource } from "eventsource";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { statusEventSchema, type StatusEvent } from "../contract/index.js";
import { sessions } from "../db/schema.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { GRAIN_DIFFERENCES } from "../presenters/grain-differences.js";
import { loadWebContract, toWire } from "../testing/web-contract.js";

/*
 * api/clients/http-api.js is the file Thiago drops in place of web/js/mock-api.js. It is evaluated
 * here as the browser would run it (a classic script that declares a global `api`), with a fetch
 * and an EventSource that keep the session cookie like `credentials: "include"` does.
 */

const CLIENT = new URL("../../clients/http-api.js", import.meta.url);
const OTHER_MINT = "So11111111111111111111111111111111111111112";

type ClientApi = Record<string, unknown>;

/** A cookie jar shared by fetch and EventSource, as a browser tab has. */
function browserLike() {
  let cookie: string | undefined;
  const cookieFetch = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    const headers = new Headers(init.headers);
    if (cookie !== undefined) headers.set("cookie", cookie);
    const response = await fetch(input, { ...init, headers });
    for (const set of response.headers.getSetCookie()) cookie = set.split(";")[0];
    return response;
  };
  class CookieEventSource extends EventSource {
    constructor(url: string | URL, init?: { withCredentials?: boolean }) {
      super(url, { ...init, fetch: (input, options) => cookieFetch(input, options) });
    }
  }
  return { cookieFetch, CookieEventSource };
}

function loadClient(base: string, options: { eventSource?: boolean } = {}): ClientApi {
  const { cookieFetch, CookieEventSource } = browserLike();
  const context = vm.createContext({
    THREADLINE_API_BASE: base,
    fetch: cookieFetch,
    EventSource: options.eventSource === false ? undefined : CookieEventSource,
    setTimeout,
    clearTimeout,
    URLSearchParams,
    console,
  });
  new vm.Script(readFileSync(CLIENT, "utf8"), { filename: CLIENT.pathname }).runInContext(context);
  const client: unknown = vm.runInContext("api", context);
  if (typeof client !== "object" || client === null) throw new Error("http-api.js did not define `api`");
  return client as ClientApi;
}

const call = async (client: ClientApi, method: string, ...args: unknown[]): Promise<unknown> => {
  const fn = client[method];
  if (typeof fn !== "function") throw new Error(`api.${method} is not a function`);
  return toWire(await Reflect.apply(fn, client, args));
};

function statusEvents(client: ClientApi): { done: Promise<StatusEvent[]> } {
  const events: StatusEvent[] = [];
  const done = new Promise<StatusEvent[]>((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`build never finished: ${JSON.stringify(events.at(-1))}`)), 20_000);
    const onStatus = client["onStatus"];
    if (typeof onStatus !== "function") throw new Error("no onStatus");
    Reflect.apply(onStatus, client, [
      (raw: unknown) => {
        const event = parseOrFail(statusEventSchema, toWire(raw), "client status event");
        events.push(event);
        if (Object.values(event.modules).every(s => s === "ready" || s === "partial" || s === "failed")) {
          clearTimeout(timeout);
          resolve(events);
        }
      },
    ]);
  });
  return { done };
}

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, timeScale: 10 });
});

afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("api/clients/http-api.js", () => {
  it("exposes the mock's methods with the same signatures, and DEMO_CASE", () => {
    const mock = loadWebContract();
    const client = loadClient(api.url);
    for (const name of mock.methodNames()) expect(typeof client[name], name).toBe("function");
    for (const name of mock.methodNames()) {
      expect((client[name] as (...args: unknown[]) => unknown).length, `${name} arity`).toBe(mock.arity(name));
    }
    expect(client["DEMO_CASE"]).toBe(mock.member("DEMO_CASE"));
  });

  it("answers like the mock, keeping the session between calls", async () => {
    /* The API derives case 0142 with the engine: the mock gets the closed list of differences. */
    const mock = loadWebContract({ differences: GRAIN_DIFFERENCES });
    const client = loadClient(api.url);
    /*
     * Same allowed differences as the parity test: read time, creation timestamps, generated ids, and
     * the additive fields of contract-changes.md C06 on a watch (checked there, then taken out).
     */
    const strip = (method: string, answer: unknown) => {
      const copy = structuredClone(answer) as { meta?: { read_at?: string }; data?: { at?: string; id?: string; rules?: unknown; target_ref?: unknown } };
      delete copy.meta?.read_at;
      if (method === "addNote" && copy.data && typeof copy.data === "object") delete copy.data.at;
      /* R0 (hardening A6): a seeded alert without evidence carries a gap; checked, then taken out. */
      if (method === "listAlerts" && Array.isArray(copy.data)) {
        for (const alert of copy.data as Record<string, unknown>[]) {
          if (alert["ev"] === undefined) delete alert["gap"];
        }
      }
      if (method === "createWatch" && copy.data && typeof copy.data === "object") {
        delete copy.data.id;
        delete copy.data.rules;
        delete copy.data.target_ref;
      }
      return copy;
    };
    for (const [method, args] of [
      ["getCase", ["0142"]],
      ["getModule", ["0142", "holders"]],
      ["getLink", ["0142", "w2-w4"]],
      ["getEvidence", ["0142", "S-02"]],
      ["addNote", ["0142", "kept by the cookie"]],
      ["addNote", ["0142", ""]],
      ["getShare", ["0142"]],
      ["createWatch", [{ kind: "token", target: "$GRAIN", rule: "a new pool appears" }]],
      ["markAlertsSeen", []],
      ["listAlerts", []],
    ] as const) {
      const answer = await call(client, method, ...args);
      if (method === "listAlerts") {
        const listed = answer as { data: Record<string, unknown>[] };
        for (const alert of listed.data.filter(a => a["ev"] === undefined)) expect(alert["gap"]).toBe(DEMO_ALERT_GAP);
      }
      if (method === "createWatch") {
        const created = answer as { data: { rules: unknown; target_ref: unknown } };
        expect(created.data.rules).toEqual([{ rule_id: "token.new_pool", params: {}, label: "a new pool appears" }]);
        expect(created.data.target_ref).toEqual({ mint: "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump" });
      }
      expect(strip(method, answer), method).toEqual(strip(method, await mock.call(method, ...args)));
    }
    const notes = (await call(client, "listNotes", "0142")) as { data: { text: string }[] };
    expect(notes.data.map(n => n.text)).toContain("kept by the cookie");
  });

  it("follows a build over SSE until every module is done", async () => {
    const client = loadClient(api.url);
    const { done } = statusEvents(client);
    const created = (await call(client, "createCase", OTHER_MINT)) as { ok: boolean };
    expect(created.ok).toBe(true);
    const events = await done;
    expect(Object.values(events.at(-1)?.modules ?? {})).not.toContain("building");
    expect(events.length).toBeGreaterThan(5);
    expect(new Set(events.map(e => JSON.stringify(e.modules))).size).toBe(events.length);
  });

  it("falls back to polling every 2 s when EventSource is not available", async () => {
    const client = loadClient(api.url, { eventSource: false });
    const { done } = statusEvents(client);
    await call(client, "createCase", OTHER_MINT);
    const events = await done;
    expect(events.at(-1)?.modules).toMatchObject({ overview: "ready", social: "partial", summary: "ready" });
  });

  it("returns a network error envelope instead of throwing when the API is unreachable", async () => {
    const client = loadClient("http://127.0.0.1:9");
    for (const [method, args, route] of [
      ["createCase", [OTHER_MINT], "POST /cases"],
      ["getCase", ["0142"], "GET /cases/0142"],
      ["getModule", ["0142", "overview"], "GET /cases/0142/modules/overview"],
      ["addNote", ["0142", "x"], "POST /cases/0142/notes"],
      ["deleteWatch", ["w1"], "DELETE /watches/w1"],
      ["markAlertsSeen", [], "POST /alerts/seen"],
    ] as const) {
      const answer = await call(client, method, ...args);
      expect(answer, method).toMatchObject({ ok: false, data: null, error: { code: "network" }, meta: { route } });
    }
  });

  it("treats an answer that is not an envelope as a network error", async () => {
    const proxy: Server = createServer((_req, res) => {
      res.writeHead(502, { "content-type": "text/html" });
      res.end("<h1>Bad gateway</h1>");
    });
    await new Promise<void>(resolve => proxy.listen(0, "127.0.0.1", resolve));
    try {
      const address = proxy.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      const answer = await call(loadClient(`http://127.0.0.1:${port}`), "listWatches");
      expect(answer).toMatchObject({ ok: false, error: { code: "network", message: expect.stringContaining("HTTP 502") } });
    } finally {
      proxy.close();
    }
  });
});

describe("api/clients/http-api.js, the routes about everyone's cases and the funnel (C31, C32)", () => {
  const EVENTS = { visit: "abcdefghij012345", mode: "demo", events: [{ name: "gate_viewed" }, { name: "module_opened", props: { module: "holders" } }] };

  /** The client in a context whose fetch and navigator the test watches. */
  function spied(context: Record<string, unknown>): ClientApi {
    const vmContext = vm.createContext({ THREADLINE_API_BASE: "https://threadline.test/api", setTimeout, clearTimeout, URLSearchParams, console, Blob, ...context });
    new vm.Script(readFileSync(CLIENT, "utf8"), { filename: CLIENT.pathname }).runInContext(vmContext);
    return vm.runInContext("api", vmContext) as ClientApi;
  }

  it("listRecentCases reads GET /recent-cases with its limit", async () => {
    const answer = await call(loadClient(api.url), "listRecentCases", 5);
    expect(answer).toMatchObject({ ok: true, meta: { route: "GET /recent-cases" } });
    const list = (answer as { data: { case_id: string }[] }).data;
    expect(list.length).toBeLessThanOrEqual(5);
    expect(list.map(c => c.case_id)).toContain("0142");
  });

  it("recordEvents posts without cookies (credentials: omit) and keeps the request alive past the page", async () => {
    const seen: { url: string; init: RequestInit }[] = [];
    const client = spied({
      fetch: async (url: string, init: RequestInit) => {
        seen.push({ url, init });
        return Response.json({ ok: true, data: { accepted: 2 }, error: null, meta: { read_at: "2026-11-17T10:00:00Z", sources: [], route: "POST /events" } }, { status: 202 });
      },
    });
    expect(await call(client, "recordEvents", EVENTS)).toMatchObject({ ok: true, data: { accepted: 2 } });
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toBe("https://threadline.test/api/events");
    expect(seen[0]?.init).toMatchObject({ method: "POST", credentials: "omit", keepalive: true });
    expect(JSON.parse(String(seen[0]?.init.body))).toEqual(EVENTS);
  });

  it("with beacon, recordEvents hands a text/plain body to navigator.sendBeacon, which outlives the page", async () => {
    const beacons: { url: string; type: string; text: string }[] = [];
    let fetched = false;
    const client = spied({
      fetch: async () => {
        fetched = true;
        return new Response("{}");
      },
      navigator: {
        sendBeacon: (url: string, data: Blob) => {
          beacons.push({ url, type: data.type, text: "" });
          void data.text().then(text => {
            const last = beacons.at(-1);
            if (last !== undefined) last.text = text;
          });
          return true;
        },
      },
    });
    expect(await call(client, "recordEvents", EVENTS, { beacon: true })).toEqual({ ok: true, data: { accepted: 2 }, error: null, meta: { route: "POST /events" } });
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(fetched).toBe(false);
    expect(beacons).toEqual([{ url: "https://threadline.test/api/events", type: "text/plain", text: JSON.stringify(EVENTS) }]);
  });

  it("recordEvents never throws: a network failure is the usual network envelope", async () => {
    const client = spied({ fetch: async () => Promise.reject(new TypeError("Failed to fetch")) });
    expect(await call(client, "recordEvents", EVENTS)).toMatchObject({ ok: false, data: null, error: { code: "network" }, meta: { route: "POST /events" } });
  });

  it("recordEvents stores the events against the real API, and opens no session", async () => {
    const sessionsNow = async () => (await api.runtime.database.db.select({ id: sessions.id }).from(sessions)).length;
    const before = await sessionsNow();
    const answer = await call(loadClient(api.url), "recordEvents", EVENTS);
    expect(answer).toMatchObject({ ok: true, data: { accepted: 2 }, meta: { route: "POST /events" } });
    expect(await sessionsNow()).toBe(before);
  });
});
