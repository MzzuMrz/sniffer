import { readFileSync } from "node:fs";
import vm from "node:vm";
import { z } from "zod";
import {
  evidenceMapSchema,
  fixtureSchema,
  isoInstantSchema,
  moduleIdSchema,
  modulesConfigSchema,
  seedSchema,
  watchRulesConfigSchema,
  type EvidenceMap,
  type Fixture,
  type ModuleId,
  type ModuleInfo,
  type Seed,
  type WatchRulesConfig,
} from "../contract/index.js";

/**
 * The demo data source: case 0142 ($GRAIN) exactly as the frontend's mock serves it. data.js is
 * evaluated in a `vm` context (it is a classic script that declares top-level constants), never
 * copied. The few constants that live inside mock-api.js (build latencies, the cached read time,
 * the case id and its opening date) are read from that file's text, so the mock stays the single
 * source. Both files are only read.
 */
export type WebFixture = {
  /** Mint of the demo case (`A.mint`). */
  mint: string;
  /** Id of the demo case (`DEMO_CASE`). */
  caseId: string;
  /** When the demo case was opened (`opened_at` of the cached case). */
  openedAt: string;
  /** When the cached build was read (`CACHED_READ`). */
  cachedReadAt: string;
  /** Milliseconds each module takes to build in the mock (`BUILD_MS`). */
  buildMs: Record<ModuleId, number>;
  fixture: Fixture;
  evidence: EvidenceMap;
  modules: ModuleInfo[];
  seed: Seed;
  watchRules: WatchRulesConfig;
};

const constantsSchema = z.object({
  A: z.object({ mint: z.string().min(1) }).loose(),
  FIXTURE: fixtureSchema,
  EVIDENCE: evidenceMapSchema,
  MODULES: modulesConfigSchema,
  SEED: seedSchema,
  WATCH_RULES: watchRulesConfigSchema,
});

const buildMsSchema = z.strictObject(
  Object.fromEntries(moduleIdSchema.options.map(id => [id, z.number().nonnegative()])) as Record<
    ModuleId,
    z.ZodNumber
  >,
);

const read = (dir: URL, file: string): { url: URL; text: string } => {
  const url = new URL(file, dir);
  try {
    return { url, text: readFileSync(url, "utf8") };
  } catch (error) {
    throw new Error(`demo source: cannot read ${url.pathname} (set WEB_JS_DIR to the folder of data.js)`, {
      cause: error,
    });
  }
};

/** Pulls one literal out of mock-api.js and evaluates it on its own. */
function mockConstant(source: string, pattern: RegExp, name: string): unknown {
  const match = pattern.exec(source);
  const literal = match?.[1];
  if (literal === undefined) throw new Error(`demo source: mock-api.js no longer declares ${name}`);
  const value: unknown = vm.runInNewContext(`(${literal})`, Object.create(null), { timeout: 100 });
  return JSON.parse(JSON.stringify(value));
}

const parse = <S extends z.ZodType>(schema: S, value: unknown, label: string): z.infer<S> => {
  const result = schema.safeParse(value);
  if (!result.success) throw new Error(`demo source: ${label} does not match the contract:\n${z.prettifyError(result.error)}`);
  return result.data;
};

/**
 * Checks `value` against `schema` and returns `value` itself, not Zod's copy: Zod rebuilds objects in
 * schema order, and the front renders some objects (`nodes`, `live`) in their key order. The contract
 * schemas have no transforms or defaults, so a value that parses is already its own output.
 */
const validated = <S extends z.ZodType>(schema: S, value: unknown, label: string): z.infer<S> => {
  parse(schema, value, label);
  return value as z.infer<S>;
};

export function loadWebFixture(dir: URL): WebFixture {
  const data = read(dir, "data.js");
  const context = vm.createContext({});
  new vm.Script(data.text, { filename: data.url.pathname }).runInContext(context, { timeout: 1000 });
  const constants: unknown = JSON.parse(
    JSON.stringify(vm.runInContext("({ A, FIXTURE, EVIDENCE, MODULES, SEED, WATCH_RULES })", context)),
  );
  const parsed = validated(constantsSchema, constants, "data.js");

  const mock = read(dir, "mock-api.js").text;
  return {
    mint: parsed.A.mint,
    caseId: parse(z.string().min(1), mockConstant(mock, /const DEMO_CASE = ("[^"]+");/, "DEMO_CASE"), "DEMO_CASE"),
    openedAt: parse(isoInstantSchema, mockConstant(mock, /opened_at: ("[^"]+")/, "opened_at"), "opened_at"),
    cachedReadAt: parse(isoInstantSchema, mockConstant(mock, /const CACHED_READ = ("[^"]+");/, "CACHED_READ"), "CACHED_READ"),
    buildMs: parse(buildMsSchema, mockConstant(mock, /const BUILD_MS = (\{[^}]*\});/, "BUILD_MS"), "BUILD_MS"),
    fixture: parsed.FIXTURE,
    evidence: parsed.EVIDENCE,
    modules: parsed.MODULES,
    seed: parsed.SEED,
    watchRules: parsed.WATCH_RULES,
  };
}
