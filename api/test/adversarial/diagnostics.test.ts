import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../../src/testing/api-harness.js";

/*
 * The internal routes (audit, Anexo B; hardening B13) show each case's provider calls, costs and raw
 * answers: off by default, and when on, only with the admin token. Without it they answer like a
 * route that does not exist.
 */

const ADMIN = "an-admin-token-for-this-test-0123456789";
const PATHS = ["/internal/cases/0142/diagnostics", "/internal/alerts/latency"];

describe("diagnostics", () => {
  it("are off by default", () => {
    expect(loadConfig({}).internalDiagnostics).toBe(false);
  });

  it("refuse to start on without an admin token, or with a short one", () => {
    expect(() => loadConfig({ INTERNAL_DIAGNOSTICS: "true" })).toThrow(/ADMIN_TOKEN/);
    expect(() => loadConfig({ INTERNAL_DIAGNOSTICS: "true", ADMIN_TOKEN: "short" })).toThrow(/ADMIN_TOKEN/);
  });

  describe("when on", () => {
    let db: TestDatabase;
    let api: TestApi;
    beforeAll(async () => {
      db = await createTestDatabase();
      api = await startTestApi({ databaseUrl: db.url, env: { INTERNAL_DIAGNOSTICS: "true", ADMIN_TOKEN: ADMIN } });
      /* The demo case's cached build, so the diagnostics route has something to show. */
      await fetch(`${api.url}/cases/0142`);
    }, 30_000);
    afterAll(async () => {
      await api.close();
      await db.drop();
    });

    it("answer 404 without the token, with a wrong one, or with the token not as a bearer", async () => {
      for (const path of PATHS) {
        for (const headers of [{}, { authorization: "Bearer wrong" }, { authorization: `Bearer ${ADMIN}x` }, { authorization: ADMIN }]) {
          expect((await fetch(`${api.url}${path}`, { headers })).status, `${path} ${JSON.stringify(headers)}`).toBe(404);
        }
      }
    });

    it("answer with the token", async () => {
      for (const path of PATHS) expect((await fetch(`${api.url}${path}`, { headers: { authorization: `Bearer ${ADMIN}` } })).status, path).toBe(200);
    });
  });
});
