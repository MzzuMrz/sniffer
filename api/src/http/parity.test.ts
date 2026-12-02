import { DEMO_ALERT_GAP } from "../store/user-store.js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { z } from "zod";
import { evidenceMapSchema, fixtureSchema, statusEventSchema, watchRulesConfigSchema, type StatusEvent } from "../contract/index.js";
import { parseOrFail } from "../testing/expect-schema.js";
import {
  createTestDatabase,
  HttpSession,
  startTestApi,
  waitUntilBuilt,
  type TestApi,
  type TestDatabase,
} from "../testing/api-harness.js";
import { GRAIN_DIFFERENCES } from "../presenters/grain-differences.js";
import { loadWebContract, toWire, type WebContract } from "../testing/web-contract.js";

/*
 * Parity: for every method of web/js/mock-api.js, the mock (evaluated in vm) and the HTTP route are
 * called with the same arguments, and the answers must be equal: data, error and meta. Each
 * scenario starts from a fresh mock and a fresh session, so both start from SEED.
 *
 * Since stage 4 the API serves case 0142 from the engine, not from FIXTURE. The mock is loaded with
 * the closed list of differences of presenters/grain-differences.ts applied to FIXTURE and EVIDENCE
 * (each tied to an evidence rule or to a datum that cannot be derived, documented in engine.md), so
 * every module, link, evidence and share answer is compared whole: the engine's values must be those.
 *
 * The only other differences allowed are listed below, one by one. A comparison may only mask a path
 * that this list allows for that method; anything else that differs fails the test.
 */
const ALLOWED_DIFFERENCES = {
  "*": { "meta.read_at": "when the data was read: the mock stamps the call time, the API the time of the build" },
  addNote: { "data.at": "creation timestamp of the note (YYYY-MM-DD HH:MM of now)" },
  listNotes: { "data[3].at": "creation timestamp of the note added in the scenario" },
  takeSnapshot: { "data.at": "creation timestamp of the snapshot" },
  listSnapshots: { "data[1].at": "creation timestamp of the snapshot taken in the scenario" },
  createWatch: { "data.id": "generated id, w<epoch ms>-<n> in both, with a different clock and counter" },
  listWatches: { "data[4].id": "generated id of the watch created in the scenario" },
  deleteWatch: {
    "data.id": "generated id of the watch created in the scenario",
    "meta.route": "carries that generated id: DELETE /watches/{id}",
  },
} as const satisfies Record<string, Record<string, string>>;

/*
 * Fields the API adds that the mock does not have: additive contract changes implemented on request
 * (contract-changes.md C06, phase 3: a watch's rules by id and its complete target). The API must
 * send them; they are checked against the contract and taken out before the comparison, so
 * everything else is still compared whole. Nothing else may be added.
 */
const ADDITIVE_FIELDS: Record<string, { path: "data" | "data[]"; keys: string[]; why: string }> = {
  listWatches: { path: "data[]", keys: ["target_ref", "rules"], why: "C06: rules by id and the complete target" },
  createWatch: { path: "data", keys: ["target_ref", "rules"], why: "C06: rules by id and the complete target" },
};

/**
 * The golden rule (R0, hardening A6): a seeded alert without evidence says why, in `gap` (C10).
 * Checked on every such alert, then taken out; alerts with evidence carry no gap.
 */
function withoutAlertGaps(method: string, answer: unknown): void {
  if (method !== "listAlerts" || typeof answer !== "object" || answer === null || !("data" in answer)) return;
  const data = (answer as { data: unknown }).data;
  if (!Array.isArray(data)) return;
  for (const alert of data as Record<string, unknown>[]) {
    if (alert["ev"] === undefined) {
      expect(alert["gap"], `alert ${String(alert["id"])} has no evidence and says why`).toBe(DEMO_ALERT_GAP);
      delete alert["gap"];
    } else expect("gap" in alert).toBe(false);
  }
}

/** Takes the additive fields out of an HTTP answer, after checking they are there. */
function withoutAdditive(method: string, answer: unknown): void {
  withoutAlertGaps(method, answer);
  const additive = ADDITIVE_FIELDS[method];
  if (additive === undefined || typeof answer !== "object" || answer === null || !("data" in answer)) return;
  const data = (answer as { data: unknown }).data;
  if (data === null || typeof data !== "object") return;
  const items = additive.path === "data[]" ? (Array.isArray(data) ? (data as Record<string, unknown>[]) : []) : [data as Record<string, unknown>];
  for (const item of items) {
    for (const key of additive.keys) {
      expect(key in item, `${method}: the API sends ${key} (${additive.why})`).toBe(true);
      delete item[key];
    }
  }
}

/*
 * Where the mock throws instead of answering (it reads `cases[id].read_at` of a case that does not
 * exist), there is nothing to compare. getLink and getEvidence answer `not_found` with the mock's
 * wording for an unknown case (backlog 4-05). getShare has no error code in the contract, so its
 * answer cannot be `not_found` until contract-changes.md C16 is approved: the contract check turns
 * it into a 500 `internal`, which is the honest answer for a gap in the contract.
 */
const MOCK_CRASHES = {
  "getLink with an unknown case": { status: 404, error: { code: "not_found", message: "No case 9999." } },
  "getEvidence with an unknown case": { status: 404, error: { code: "not_found", message: "No case 9999." } },
  "getShare with an unknown case": { status: 500, error: { code: "internal" } },
} as const;

const OTHER_MINT = "So11111111111111111111111111111111111111112";
const INVALID_MINT = "0OIl0OIl0OIl0OIl0OIl0OIl0OIl0OIl";

let db: TestDatabase;
let api: TestApi;

beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, timeScale: 5 });
});

afterAll(async () => {
  await api?.close();
  await db?.drop();
});

/** The mock as the engine sees case 0142: data.js with the closed list of differences applied. */
const engineMock = (): WebContract => loadWebContract({ differences: GRAIN_DIFFERENCES });
const fixture = parseOrFail(fixtureSchema, engineMock().constant("FIXTURE"), "FIXTURE");
const evidenceIds = Object.keys(parseOrFail(evidenceMapSchema, engineMock().constant("EVIDENCE"), "EVIDENCE"));
const watchRules = parseOrFail(watchRulesConfigSchema, loadWebContract().constant("WATCH_RULES"), "WATCH_RULES");
const fixtureMint = parseOrFail(z.object({ mint: z.string() }).loose(), loadWebContract().constant("A"), "A").mint;
const caseId = parseOrFail(z.string(), loadWebContract().member("DEMO_CASE"), "DEMO_CASE");

type Method = keyof typeof ALLOWED_DIFFERENCES;
type Pair = { mock: WebContract; http: HttpSession };

/** The HTTP request that implements each mock call. */
const httpCall = (http: HttpSession, method: string, args: unknown[]): Promise<unknown> => {
  const [a, b] = args;
  const id = String(a);
  const call = (verb: string, path: string, body?: unknown) => http.call(verb, path, body).then(answer => answer.body);
  switch (method) {
    case "createCase":
      return call("POST", "/cases", { mint: a });
    case "getCase":
      return call("GET", `/cases/${id}`);
    case "getModule":
      return call("GET", `/cases/${id}/modules/${String(b)}`);
    case "getLink":
      return call("GET", `/cases/${id}/links/${String(b)}`);
    case "getEvidence":
      return call("GET", `/cases/${id}/evidence/${String(b)}`);
    case "listNotes":
      return call("GET", `/cases/${id}/notes`);
    case "addNote":
      return call("POST", `/cases/${id}/notes`, { text: b });
    case "listSnapshots":
      return call("GET", `/cases/${id}/snapshots`);
    case "takeSnapshot":
      return call("POST", `/cases/${id}/snapshots`, {});
    case "getShare":
      return call("GET", `/cases/${id}/share`);
    case "listWatches":
      return call("GET", "/watches");
    case "createWatch":
      return call("POST", "/watches", a);
    case "deleteWatch":
      return call("DELETE", `/watches/${id}`);
    case "listAlerts":
      return call("GET", "/alerts");
    case "markAlertsSeen":
      return call("POST", "/alerts/seen", {});
    default:
      throw new Error(`no HTTP route mapped for ${method}`);
  }
};

/** Removes a dotted path (`data[3].at`) from a JSON value. */
function maskPath(value: unknown, path: string): void {
  const steps = path.replace(/\[(\d+)\]/g, ".$1").split(".");
  let node: unknown = value;
  for (const step of steps.slice(0, -1)) {
    if (typeof node !== "object" || node === null) return;
    node = (node as Record<string, unknown>)[step];
  }
  const last = steps.at(-1);
  if (typeof node === "object" && node !== null && last !== undefined) {
    if (!(last in node)) throw new Error(`masked path ${path} is not in the answer`);
    (node as Record<string, unknown>)[last] = "<allowed difference>";
  }
}

function allowedFor(method: string): string[] {
  const own: Record<string, string> = method in ALLOWED_DIFFERENCES ? ALLOWED_DIFFERENCES[method as Method] : {};
  return [...Object.keys(ALLOWED_DIFFERENCES["*"]), ...Object.keys(own)];
}

/** Calls the mock and the route, masks only allowed paths, and expects the rest to be equal. */
async function same(pair: Pair, method: string, args: unknown[], masks: string[] = [], httpArgs = args): Promise<unknown> {
  const allowed = allowedFor(method);
  for (const mask of masks) expect(allowed, `${method}: ${mask} is not an allowed difference`).toContain(mask);
  const fromMock = await pair.mock.call(method, ...args);
  const fromHttp = await httpCall(pair.http, method, httpArgs);
  const raw = structuredClone(fromHttp);
  withoutAdditive(method, fromHttp);
  for (const answer of [fromMock, fromHttp]) {
    if (typeof answer === "object" && answer !== null && "meta" in answer && typeof answer.meta === "object" && answer.meta !== null) {
      if ("read_at" in answer.meta) maskPath(answer, "meta.read_at");
    }
    for (const mask of masks) maskPath(answer, mask);
  }
  const label = `${method}(${args.map(a => JSON.stringify(a)).join(", ")})`;
  expect(fromHttp, label).toEqual(fromMock);
  /* Key order too: the front renders some objects (nodes, live, snapshot values) in key order. */
  expect(JSON.stringify(fromHttp), `${label}: key order`).toBe(JSON.stringify(fromMock));
  return raw;
}

const fresh = (): Pair => ({ mock: engineMock(), http: new HttpSession(api.url) });

/** Collects the mock's status events of one build. */
function mockEvents(mock: WebContract): Promise<StatusEvent[]> {
  return new Promise((resolve, reject) => {
    const events: StatusEvent[] = [];
    const timeout = setTimeout(() => reject(new Error("the mock never finished building")), 10_000);
    mock.invoke("onStatus", (raw: unknown) => {
      const event = parseOrFail(statusEventSchema, toWire(raw), "mock status event");
      events.push(event);
      if (Object.values(event.modules).every(s => s === "ready" || s === "partial")) {
        clearTimeout(timeout);
        resolve(events);
      }
    });
  });
}

const statusesByModule = (events: { modules: Record<string, string> }[]): Record<string, string[]> => {
  const byModule: Record<string, string[]> = {};
  for (const event of events) {
    for (const [module, status] of Object.entries(event.modules)) {
      const seen = (byModule[module] ??= []);
      if (seen.at(-1) !== status) seen.push(status);
    }
  }
  return byModule;
};

/** One scenario per method of the mock; the coverage test below fails if one is missing. */
const scenarios: Record<string, () => Promise<void>> = {
  async createCase() {
    for (const mint of [fixtureMint, OTHER_MINT, ` ${OTHER_MINT} `, INVALID_MINT, "", undefined]) {
      await same(fresh(), "createCase", [mint]);
    }
  },

  async getCase() {
    const pair = fresh();
    await same(pair, "getCase", [caseId]);
    await same(pair, "getCase", ["9999"]);
    /* Listening before the mock builds: it does not replay its status, and at its pace it can finish
       while the API is still answering createCase (seen under load: "the mock never finished"). */
    const mockBuilt = mockEvents(pair.mock);
    await same(pair, "createCase", [OTHER_MINT]);
    await waitUntilBuilt(pair.http, caseId);
    await mockBuilt;
    await same(pair, "getCase", [caseId]);
  },

  async getModule() {
    const pair = fresh();
    for (const module of Object.keys(fixture)) await same(pair, "getModule", [caseId, module]);
    await same(pair, "getModule", [caseId, "nope"]);
    await same(pair, "getModule", ["9999", "overview"]);

    /* A module still building: the mock and an API of its own, both at the mock's own pace (summary
       starts building ~1.4 s in), are both still queued when asked. At different paces the answer
       depended on which side was asked first and how loaded the machine was (CI: the mock had moved
       on, the API had not; under load the API at a fifth of the pace, ~0.3 s, had moved on). A demo
       build belongs to its session, so this API and the suite's do not see each other's. */
    const slow = await startTestApi({ databaseUrl: db.url, timeScale: 1 });
    try {
      const building = { mock: loadWebContract({ differences: GRAIN_DIFFERENCES, timeScale: 1 }), http: new HttpSession(slow.url) };
      await same(building, "createCase", [OTHER_MINT]);
      await same(building, "getModule", [caseId, "summary"]);
      await waitUntilBuilt(building.http, caseId);
    } finally {
      await slow.close();
    }
  },

  async getLink() {
    const pair = fresh();
    for (const link of fixture.holders.links) await same(pair, "getLink", [caseId, link.id]);
    await same(pair, "getLink", [caseId, "nope"]);
  },

  async getEvidence() {
    const pair = fresh();
    for (const id of evidenceIds) await same(pair, "getEvidence", [caseId, id]);
    await same(pair, "getEvidence", [caseId, "E-99"]);
  },

  async listNotes() {
    await same(fresh(), "listNotes", [caseId]);
  },

  async addNote() {
    const pair = fresh();
    await same(pair, "addNote", [caseId, "  Funder sends again.  "], ["data.at"]);
    await same(pair, "listNotes", [caseId], ["data[3].at"]);
    await same(pair, "addNote", [caseId, "   "]);
    await same(pair, "addNote", [caseId, "x".repeat(1001)]);
    await same(pair, "addNote", [caseId, undefined]);
  },

  async listSnapshots() {
    await same(fresh(), "listSnapshots", [caseId]);
  },

  async takeSnapshot() {
    const pair = fresh();
    await same(pair, "takeSnapshot", [caseId], ["data.at"]);
    await same(pair, "listSnapshots", [caseId], ["data[1].at"]);
  },

  async getShare() {
    await same(fresh(), "getShare", [caseId]);
  },

  async listWatches() {
    await same(fresh(), "listWatches", []);
  },

  async createWatch() {
    const pair = fresh();
    const tokenRule = watchRules.token[0] ?? "";
    await same(pair, "createWatch", [{ kind: "wallet", target: " 9cTe…4b7W ", rule: watchRules.wallet[0] }], ["data.id"]);
    await same(pair, "listWatches", [], ["data[4].id"]);
    await same(pair, "createWatch", [{ kind: "nft", target: "$GRAIN", rule: tokenRule }]);
    await same(pair, "createWatch", [{ kind: "token", target: "   ", rule: tokenRule }]);
    await same(pair, "createWatch", [{ kind: "token", target: "$GRAIN", rule: "goes to the moon" }]);
    await same(pair, "createWatch", [{ kind: "token", target: "$GRAIN", rule: watchRules.token[1] }]);
  },

  async deleteWatch() {
    const pair = fresh();
    const rule = watchRules.account[0];
    const created = await pair.mock.call("createWatch", { kind: "account", target: "@someone", rule });
    const createdHttp = await httpCall(pair.http, "createWatch", [{ kind: "account", target: "@someone", rule }]);
    const mockId = parseOrFail(z.object({ data: z.object({ id: z.string() }) }).loose(), created, "mock watch").data.id;
    const httpId = parseOrFail(z.object({ data: z.object({ id: z.string() }) }).loose(), createdHttp, "api watch").data.id;
    await same(pair, "deleteWatch", [mockId], ["data.id", "meta.route"], [httpId]);
    await same(pair, "deleteWatch", ["w1"]);
    await same(pair, "deleteWatch", ["w1"]);
    await same(pair, "listWatches", []);
  },

  async listAlerts() {
    await same(fresh(), "listAlerts", []);
  },

  async markAlertsSeen() {
    const pair = fresh();
    await same(pair, "markAlertsSeen", []);
    await same(pair, "listAlerts", []);
  },

  async onStatus() {
    const pair = fresh();
    const mockBuilt = mockEvents(pair.mock);
    await same(pair, "createCase", [OTHER_MINT]);
    const streamed = await pair.http.events(caseId);
    const events = await mockBuilt;
    const statusEvents = streamed.filter(e => e.event === "status").map(e => parseOrFail(statusEventSchema, e.data, "SSE status"));
    /* The stream replays from the first change, so the client sees what onStatus sees in the mock. */
    expect(statusEvents[0]).toEqual(events[0]);
    expect(statusEvents.length).toBe(events.length);
    expect(statusesByModule(statusEvents)).toEqual(statusesByModule(events));
    expect(statusEvents.at(-1)).toEqual(events.at(-1));
    expect(streamed.at(-1)?.event).toBe("done");
  },
};

describe("parity with web/js/mock-api.js", () => {
  it("compares every evidence the engine cites, data.js's and the new ones", () => {
    expect(evidenceIds).toHaveLength(31);
  });

  it("has a scenario for every method of the mock", () => {
    const methods = loadWebContract().methodNames().sort();
    expect(Object.keys(scenarios).sort()).toEqual(methods);
  });

  it.each(Object.keys(scenarios))("%s answers like the mock", async method => {
    const scenario = scenarios[method];
    if (scenario === undefined) throw new Error(`no scenario for ${method}`);
    await scenario();
  });

  it.each(Object.entries(MOCK_CRASHES))("%s: the mock throws, the API answers", async (label, expected) => {
    const method = label.split(" ")[0] ?? "";
    const args = method === "getShare" ? ["9999"] : ["9999", method === "getLink" ? "f-subj" : "E-01"];
    await expect(loadWebContract().call(method, ...args)).rejects.toThrow(/read_at/);
    const path = method === "getShare" ? "/cases/9999/share" : method === "getLink" ? "/cases/9999/links/f-subj" : "/cases/9999/evidence/E-01";
    const answer = await new HttpSession(api.url).call("GET", path);
    expect(answer.status).toBe(expected.status);
    expect(answer.body).toMatchObject({ ok: false, data: null, error: expected.error });
  });
});
