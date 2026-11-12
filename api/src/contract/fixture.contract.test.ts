import { describe, expect, it } from "vitest";
import { z } from "zod";
import { parseOrFail } from "../testing/expect-schema.js";
import { loadWebContract } from "../testing/web-contract.js";
import {
  evidenceLevelSchema,
  evidenceMapSchema,
  fixtureSchema,
  levelsConfigSchema,
  mintSchema,
  moduleIdSchema,
  modules,
  modulesConfigSchema,
  seedSchema,
  watchKindSchema,
  watchRulesConfigSchema,
} from "./index.js";

/*
 * Contract test, part 1: every constant of web/js/data.js validates against its schema.
 * If something here fails, the schema is wrong, not the fixture: web/ is not edited.
 */

const web = loadWebContract();
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/** Keys whose value is a list of evidence ids, anywhere in the contract. */
const EVIDENCE_REF_KEYS = new Set(["ev", "noteEv", "onEv", "accEv"]);

function collectEvidenceRefs(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectEvidenceRefs(item, found);
  } else if (isRecord(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (EVIDENCE_REF_KEYS.has(key) && Array.isArray(child)) {
        for (const id of child) found.push(String(id));
      } else {
        collectEvidenceRefs(child, found);
      }
    }
  }
  return found;
}

describe("data.js against the contract schemas", () => {
  it("FIXTURE holds the nine modules and nothing else", () => {
    const fixture = web.constant("FIXTURE");
    expect(isRecord(fixture) ? Object.keys(fixture) : []).toEqual(moduleIdSchema.options);
    parseOrFail(fixtureSchema, fixture, "FIXTURE");
  });

  it.each(moduleIdSchema.options)("FIXTURE.%s validates against its module schema", id => {
    const fixture = web.constant("FIXTURE");
    const payload = isRecord(fixture) ? fixture[id] : undefined;
    parseOrFail(modules[id].fixture, payload, `FIXTURE.${id}`);
  });

  it("EVIDENCE validates, every entry", () => {
    const evidence = parseOrFail(evidenceMapSchema, web.constant("EVIDENCE"), "EVIDENCE");
    expect(Object.keys(evidence)).toHaveLength(18);
  });

  it("SEED validates: notes, snapshots, watches, alerts and nothing else", () => {
    const seed = parseOrFail(seedSchema, web.constant("SEED"), "SEED");
    expect(seed.notes.length).toBeGreaterThan(0);
    expect(seed.snapshots.length).toBeGreaterThan(0);
    expect(seed.watches.length).toBeGreaterThan(0);
    expect(seed.alerts.length).toBeGreaterThan(0);
  });

  it("MODULES lists the nine module ids of the contract, in order", () => {
    const list = parseOrFail(modulesConfigSchema, web.constant("MODULES"), "MODULES");
    expect(list.map(m => m.id)).toEqual(moduleIdSchema.options);
  });

  it("LEVELS lists the four evidence levels of the contract, in order", () => {
    const list = parseOrFail(levelsConfigSchema, web.constant("LEVELS"), "LEVELS");
    expect(list.map(([level]) => level)).toEqual(evidenceLevelSchema.options);
  });

  it("WATCH_RULES has rules for every watch kind and no other", () => {
    const rules = parseOrFail(watchRulesConfigSchema, web.constant("WATCH_RULES"), "WATCH_RULES");
    expect(Object.keys(rules)).toEqual(watchKindSchema.options);
  });

  it("A holds the full mint and display addresses", () => {
    const addresses = parseOrFail(z.record(z.string(), z.string().min(1)), web.constant("A"), "A");
    parseOrFail(mintSchema, addresses["mint"], "A.mint");
  });
});

describe("references inside data.js resolve", () => {
  it("every evidence id cited in FIXTURE and SEED exists in EVIDENCE", () => {
    const evidence = parseOrFail(evidenceMapSchema, web.constant("EVIDENCE"), "EVIDENCE");
    const cited = [...collectEvidenceRefs(web.constant("FIXTURE")), ...collectEvidenceRefs(web.constant("SEED"))];
    expect(cited.length).toBeGreaterThan(40);
    expect(cited.filter(id => !(id in evidence))).toEqual([]);
  });

  it("every link joins two nodes of the holder map", () => {
    const { holders } = parseOrFail(fixtureSchema, web.constant("FIXTURE"), "FIXTURE");
    const dangling = holders.links.filter(link => !(link.from in holders.nodes) || !(link.to in holders.nodes));
    expect(dangling).toEqual([]);
  });
});

/* The schemas are strict: these mutations of the real fixture must be rejected. */
describe("the schemas reject what the contract does not define", () => {
  const overview = (): Record<string, unknown> => {
    const fixture = web.constant("FIXTURE");
    const value = isRecord(fixture) ? fixture["overview"] : undefined;
    if (!isRecord(value)) throw new Error("FIXTURE.overview is missing");
    return value;
  };

  it("rejects an unknown field", () => {
    expect(modules.overview.fixture.safeParse({ ...overview(), score: 82 }).success).toBe(false);
  });

  it("rejects a missing field", () => {
    const { intro: _intro, ...rest } = overview();
    expect(modules.overview.fixture.safeParse(rest).success).toBe(false);
  });

  it("rejects an evidence level outside the four", () => {
    const findings = [{ level: "proven", text: "x" }];
    expect(modules.overview.fixture.safeParse({ ...overview(), findings }).success).toBe(false);
  });

  it("rejects a malformed evidence id", () => {
    const findings = [{ level: "fact", text: "x", ev: ["E04"] }];
    expect(modules.overview.fixture.safeParse({ ...overview(), findings }).success).toBe(false);
  });
});
