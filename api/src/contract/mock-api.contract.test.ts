import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseOrFail } from "../testing/expect-schema.js";
import { loadWebContract, toWire, type WebContract } from "../testing/web-contract.js";
import {
  errorCodeSchema,
  errorEnvelopeSchema,
  evidenceMapSchema,
  fixtureSchema,
  moduleIdSchema,
  modules,
  modulesConfigSchema,
  routes,
  statusEventSchema,
  successEnvelopeOf,
  watchRulesConfigSchema,
  type ErrorCode,
  type MockRouteName,
  type StatusEvent,
  type SuccessMeta,
} from "./index.js";

/*
 * Contract test, part 2: every method of web/js/mock-api.js is called and every answer validates
 * against the schema of its route, success and error. Each scenario runs on a fresh mock.
 * If something here fails, the schema is wrong, not the mock: web/ is not edited.
 */

const DEMO_CASE = "0142";
const CACHED_READ = "2026-10-19T14:22:00Z";
const OTHER_MINT = "So11111111111111111111111111111111111111112";

const fixture = parseOrFail(fixtureSchema, loadWebContract().constant("FIXTURE"), "FIXTURE");
const evidence = parseOrFail(evidenceMapSchema, loadWebContract().constant("EVIDENCE"), "EVIDENCE");
const moduleList = parseOrFail(modulesConfigSchema, loadWebContract().constant("MODULES"), "MODULES");
const watchRules = parseOrFail(watchRulesConfigSchema, loadWebContract().constant("WATCH_RULES"), "WATCH_RULES");
const fixtureMint = parseOrFail(z.strictObject({ mint: z.string() }).loose(), loadWebContract().constant("A"), "A").mint;

/** Error codes the scenarios actually got back from the mock. */
const codesSeen = new Set<ErrorCode>();

/** Validates a successful answer of `name` and returns its payload and meta, typed. */
function expectOk<D extends z.ZodType>(
  route: { path: RegExp; data: D; response: z.ZodType },
  answer: unknown,
  label = String(route.path),
): { data: z.infer<D>; meta: SuccessMeta } {
  parseOrFail(route.response, answer, `${label} answer`);
  const envelope = parseOrFail(successEnvelopeOf(z.unknown(), route.path), answer, `${label} success envelope`);
  return { data: parseOrFail(route.data, envelope.data, `${label} data`), meta: envelope.meta };
}

/** Validates an error answer of `name` and checks its code. */
function expectError(name: MockRouteName, answer: unknown, code: ErrorCode): void {
  parseOrFail(routes[name].response, answer, `${name} error answer`);
  const envelope = parseOrFail(errorEnvelopeSchema, answer, `${name} error envelope`);
  expect(routes[name].errors).toContain(code);
  expect(envelope.error.code).toBe(code);
  /* The envelope's code is the one asserted just above (the envelope schema also admits server-only codes, C22). */
  codesSeen.add(code);
}

const allStatuses = (status: string) => Object.fromEntries(moduleIdSchema.options.map(id => [id, status]));

/** Resolves once every module of the case is served (ready or partial). */
function untilBuilt(web: WebContract): Promise<StatusEvent[]> {
  return new Promise((resolve, reject) => {
    const events: StatusEvent[] = [];
    const timeout = setTimeout(() => reject(new Error("the case never finished building")), 5000);
    web.invoke("onStatus", (raw: unknown) => {
      const event = parseOrFail(statusEventSchema, toWire(raw), "status event");
      events.push(event);
      if (events.length > 1 && Object.values(event.modules).every(s => s === "ready" || s === "partial")) {
        clearTimeout(timeout);
        resolve(events);
      }
    });
  });
}

/** One scenario per method of `api`. The coverage test below fails if a method has none. */
const scenarios: Record<string, (web: WebContract) => Promise<void>> = {
  async onStatus(web) {
    const built = untilBuilt(web);
    const seenByOther: unknown[] = [];
    const unsubscribe = web.invoke("onStatus", (event: unknown) => seenByOther.push(event));
    expect(typeof unsubscribe).toBe("function");

    expectOk(routes.createCase, await web.call("createCase", fixtureMint));
    const events = await built;

    /* One event when the case is queued, then one per status change: 9 building + 9 final. */
    expect(events).toHaveLength(19);
    expect(events[0]).toEqual({ case_id: DEMO_CASE, modules: allStatuses("queued") });
    expect(events.at(-1)?.modules).toEqual({ ...allStatuses("ready"), social: "partial" });
    const statuses = new Set(events.flatMap(event => Object.values(event.modules)));
    expect([...statuses].sort()).toEqual(["building", "partial", "queued", "ready"]);
    expect(seenByOther).toHaveLength(19);

    if (typeof unsubscribe === "function") unsubscribe();
    const again = untilBuilt(web);
    await web.call("createCase", fixtureMint);
    await again;
    expect(seenByOther).toHaveLength(19);
  },

  async createCase(web) {
    const own = expectOk(routes.createCase, await web.call("createCase", `  ${fixtureMint}  `));
    expect(own.data).toEqual({ case_id: DEMO_CASE, mint: fixtureMint, demo: false, modules: allStatuses("queued") });
    expect(own.meta.sources).toEqual([]);

    const other = expectOk(routes.createCase, await web.call("createCase", OTHER_MINT));
    expect(other.data).toMatchObject({ case_id: DEMO_CASE, mint: OTHER_MINT, demo: true });

    for (const bad of ["not a mint", "", undefined, "0OIl".repeat(10), "a".repeat(31), "a".repeat(45)]) {
      expectError("createCase", await web.call("createCase", bad), "invalid_mint");
    }
  },

  async getCase(web) {
    const cached = expectOk(routes.getCase, await web.call("getCase", DEMO_CASE));
    expect(cached.data).toEqual({
      id: DEMO_CASE,
      mint: fixtureMint,
      input: fixtureMint,
      opened_at: "2026-03-14T10:30:00Z",
      modules: { ...allStatuses("ready"), social: "partial" },
    });
    expect(cached.meta).toEqual({ read_at: CACHED_READ, sources: [], route: `GET /cases/${DEMO_CASE}` });

    /* After a rebuild, `mint` stays the case's and `input` is what was pasted. */
    await web.call("createCase", OTHER_MINT);
    const rebuilt = expectOk(routes.getCase, await web.call("getCase", DEMO_CASE));
    expect(rebuilt.data.mint).toBe(fixtureMint);
    expect(rebuilt.data.input).toBe(OTHER_MINT);
    expect(rebuilt.meta.read_at).not.toBe(CACHED_READ);

    expectError("getCase", await web.call("getCase", "9999"), "not_found");
  },

  async getModule(web) {
    for (const id of moduleIdSchema.options) {
      const { data, meta } = expectOk(routes.getModule, await web.call("getModule", DEMO_CASE, id));
      const { sources, ...payload } = fixture[id];
      expect(data).toEqual({ module: id, status: id === "social" ? "partial" : "ready", ...payload });
      parseOrFail(modules[id].data, data, `getModule ${id} data`);
      expect(meta).toEqual({ read_at: CACHED_READ, sources, route: `GET /cases/${DEMO_CASE}/modules/${id}` });
    }

    expectError("getModule", await web.call("getModule", "9999", "overview"), "not_found");
    expectError("getModule", await web.call("getModule", DEMO_CASE, "nope"), "not_found");

    /* Right after POST /cases every module is queued or building: not served yet. */
    const built = untilBuilt(web);
    await web.call("createCase", fixtureMint);
    expectError("getModule", await web.call("getModule", DEMO_CASE, "summary"), "module_building");
    await built;
    expectOk(routes.getModule, await web.call("getModule", DEMO_CASE, "summary"));
  },

  async getLink(web) {
    expect(fixture.holders.links.length).toBeGreaterThan(0);
    for (const link of fixture.holders.links) {
      const { data, meta } = expectOk(routes.getLink, await web.call("getLink", DEMO_CASE, link.id));
      expect(data).toEqual(link);
      expect(meta.sources).toEqual(["indexer"]);
      expect(meta.read_at).toBe(CACHED_READ);
    }
    expectError("getLink", await web.call("getLink", DEMO_CASE, "nope"), "not_found");
  },

  async getEvidence(web) {
    const moduleNames = moduleList.map(m => m.name);
    for (const [id, record] of Object.entries(evidence)) {
      const { data, meta } = expectOk(routes.getEvidence, await web.call("getEvidence", DEMO_CASE, id));
      expect(data).toMatchObject({ id, ...record });
      expect(data.cited_in.filter(name => !moduleNames.includes(name))).toEqual([]);
      expect(meta.sources).toEqual([record.kind === "tx" ? "solana-rpc" : "archive"]);
    }
    expectError("getEvidence", await web.call("getEvidence", DEMO_CASE, "E-99"), "not_found");
  },

  async listNotes(web) {
    const { data, meta } = expectOk(routes.listNotes, await web.call("listNotes", DEMO_CASE));
    expect(data).toHaveLength(3);
    expect(meta.sources).toEqual([]);
  },

  async addNote(web) {
    const { data } = expectOk(routes.addNote, await web.call("addNote", DEMO_CASE, "  checked the funder again  "));
    expect(data).toMatchObject({ text: "checked the funder again", ev: [] });
    expectOk(routes.addNote, await web.call("addNote", DEMO_CASE, "x".repeat(1000)));

    expectError("addNote", await web.call("addNote", DEMO_CASE, "   "), "empty_note");
    expectError("addNote", await web.call("addNote", DEMO_CASE, undefined), "empty_note");
    expectError("addNote", await web.call("addNote", DEMO_CASE, "x".repeat(1001)), "note_too_long");

    const list = expectOk(routes.listNotes, await web.call("listNotes", DEMO_CASE));
    expect(list.data).toHaveLength(5);
    expect(list.data.at(-1)?.text).toBe("x".repeat(1000));
  },

  async listSnapshots(web) {
    const { data } = expectOk(routes.listSnapshots, await web.call("listSnapshots", DEMO_CASE));
    expect(data.map(s => s.id)).toEqual(["snap-1"]);
  },

  async takeSnapshot(web) {
    const { data } = expectOk(routes.takeSnapshot, await web.call("takeSnapshot", DEMO_CASE));
    expect(data).toMatchObject({ id: "snap-2", by: "you", values: fixture.cases.live });
    const list = expectOk(routes.listSnapshots, await web.call("listSnapshots", DEMO_CASE));
    expect(list.data.map(s => s.id)).toEqual(["snap-1", "snap-2"]);
  },

  async getShare(web) {
    const { data, meta } = expectOk(routes.getShare, await web.call("getShare", DEMO_CASE));
    expect(data.blocks).toEqual(fixture.summary.blocks);
    expect(data.gaps).toEqual(fixture.summary.gaps);
    expect(meta.sources).toEqual(data.sources);
    expect(JSON.stringify(data)).not.toContain("Saved as evidence");
  },

  async listWatches(web) {
    const { data } = expectOk(routes.listWatches, await web.call("listWatches"));
    expect(data.map(w => w.id)).toEqual(["w1", "w2", "w3", "w4"]);
  },

  async createWatch(web) {
    /* Every rule the contract offers, for every kind, creates a watch. */
    for (const [kind, rules] of Object.entries(watchRules)) {
      for (const rule of rules) {
        const { data } = expectOk(routes.createWatch, await web.call("createWatch", { kind, target: ` new-${kind} `, rule }));
        expect(data).toMatchObject({ kind, target: `new-${kind}`, rule });
      }
    }

    const rule = watchRules.wallet[0];
    expectError("createWatch", await web.call("createWatch", { kind: "pool", target: "x", rule }), "bad_kind");
    expectError("createWatch", await web.call("createWatch", { kind: "wallet", target: "  ", rule }), "empty_target");
    expectError("createWatch", await web.call("createWatch", { kind: "wallet", target: "x", rule: "x" }), "bad_rule");
    expectError("createWatch", await web.call("createWatch", { kind: "wallet", target: "new-wallet", rule }), "duplicate");

    const list = expectOk(routes.listWatches, await web.call("listWatches"));
    expect(list.data).toHaveLength(4 + Object.values(watchRules).flat().length);
  },

  async deleteWatch(web) {
    const { data } = expectOk(routes.deleteWatch, await web.call("deleteWatch", "w2"));
    expect(data).toEqual({ id: "w2" });
    expectError("deleteWatch", await web.call("deleteWatch", "w2"), "not_found");
    const list = expectOk(routes.listWatches, await web.call("listWatches"));
    expect(list.data.map(w => w.id)).toEqual(["w1", "w3", "w4"]);
  },

  async listAlerts(web) {
    const { data } = expectOk(routes.listAlerts, await web.call("listAlerts"));
    expect(data.map(a => a.id)).toEqual(["a4", "a3", "a2", "a1"]);
    expect(data.filter(a => !a.seen)).toHaveLength(2);
  },

  async markAlertsSeen(web) {
    const { data } = expectOk(routes.markAlertsSeen, await web.call("markAlertsSeen"));
    expect(data).toEqual({ unseen: 0 });
    const list = expectOk(routes.listAlerts, await web.call("listAlerts"));
    expect(list.data.every(a => a.seen)).toBe(true);
  },
};

describe("mock-api.js against the contract schemas", () => {
  it("has a scenario for every method of api, and a route schema for every route", () => {
    const methods = loadWebContract().methodNames().sort();
    expect(Object.keys(scenarios).sort()).toEqual(methods);
    expect([...Object.keys(routes), "onStatus"].sort()).toEqual(methods);
  });

  it("exposes the demo case id", () => {
    expect(loadWebContract().member("DEMO_CASE")).toBe(DEMO_CASE);
  });

  for (const [name, run] of Object.entries(scenarios)) {
    it(`${name}: every answer validates`, () => run(loadWebContract()));
  }

  /* Runs last: tests of a file run in order. */
  it("the scenarios got every error code of the contract back from the mock", () => {
    expect([...codesSeen].sort()).toEqual([...errorCodeSchema.options].sort());
  });
});
