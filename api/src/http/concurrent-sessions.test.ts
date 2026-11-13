import { describe, expect, it } from "vitest";
import { createTestDatabase, startTestApi } from "../testing/api-harness.js";

/*
 * Found by the load test (docs/backend/research/load-report.md): in live mode, creating a session
 * resolved the seed watches' targets with a query outside its transaction while holding it, so
 * twenty new visitors at once held the whole connection pool and every request hung. Now forty
 * at once all get their answer.
 */
describe("many new visitors at once", () => {
  it("live mode: forty cookieless requests at once all answer, and the pool is not left in transactions", async () => {
    const db = await createTestDatabase();
    const api = await startTestApi({ databaseUrl: db.url, workers: false, env: { DATA_MODE: "live", HELIUS_API_KEY: "fake-helius-key-0123456789abcdef" } });
    try {
      const started = performance.now();
      const statuses = await Promise.all(Array.from({ length: 40 }, () => fetch(`${api.url}/queue`, { signal: AbortSignal.timeout(20_000) }).then(r => r.status)));
      expect(statuses.every(s => s === 200)).toBe(true);
      expect(performance.now() - started).toBeLessThan(15_000);
      expect((await fetch(`${api.url}/ready`)).status).toBe(200);
    } finally {
      await api.close();
      await db.drop();
    }
  }, 60_000);
});
