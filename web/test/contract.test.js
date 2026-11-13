/* The build adapts the contract scripts (js/data.js, js/mock-api.js) into ES modules without editing
   them. These tests pin that adaptation: the files on disk stay classic scripts, and what the app
   imports is the real mock with its envelope. */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { api, A, EVIDENCE, LEVELS, MODULES, WATCH_RULES } from "../src/contract.js";

const JS_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "js");
const source = file => readFileSync(join(JS_DIR, file), "utf8");

describe("contract adapter", () => {
  it("leaves the contract files as classic scripts", () => {
    for (const file of ["data.js", "mock-api.js"]) {
      expect(source(file)).not.toMatch(/^\s*(import|export)\b/m);
    }
  });

  it("exposes the fixture and the mock API", () => {
    expect(MODULES.map(m => m.id)).toEqual(["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"]);
    expect(LEVELS.map(([k]) => k)).toEqual(["fact", "indication", "hypothesis", "weak"]);
    expect(Object.keys(WATCH_RULES)).toEqual(["token", "wallet", "account"]);
    expect(EVIDENCE["E-04"].kind).toBe("tx");
    expect(A.mint).toMatch(/pump$/);
    expect(api.DEMO_CASE).toBe("0142");
  });

  it("answers with the envelope, read_at included", async () => {
    const res = await api.getModule(api.DEMO_CASE, "overview");
    expect(res).toMatchObject({ ok: true, error: null, meta: { route: "GET /cases/0142/modules/overview" } });
    expect(typeof res.meta.read_at).toBe("string");
    const bad = await api.createCase("not a mint");
    expect(bad).toMatchObject({ ok: false, data: null, error: { code: "invalid_mint" } });
  });
});
