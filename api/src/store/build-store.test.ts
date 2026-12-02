import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { ModuleId } from "../contract/index.js";
import type { ModuleSource } from "../demo/demo-source.js";
import { ModuleRunner } from "../jobs/module-runner.js";
import type { StatusBus } from "../stream/status-bus.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";

/*
 * A module that ended stays as it ended. The queue closes a build at its time limit by failing its
 * unfinished modules (with the build_timeout gap); a module job that only starts after that must not
 * move its module back to building, nor read its source for a build nobody waits for any more.
 */

const MINT = "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump";

let db: TestDatabase;
let api: TestApi;
beforeAll(async () => {
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false });
}, 60_000);
afterAll(async () => {
  await api?.close();
  await db?.drop();
});

describe("a module's status", () => {
  it("never moves back from how it ended, and a later change is a no-op at the same number", async () => {
    const { builds } = api.runtime;
    const { build } = await builds.createBuild({ caseId: "0142", sessionId: null, mint: MINT, faults: {} });
    const closed = await builds.setStatus(build.id, "overview", "failed");
    expect(closed.modules.overview).toBe("failed");

    const late = await builds.setStatus(build.id, "overview", "building");
    expect(late.modules.overview).toBe("failed");
    expect(late.seq).toBe(closed.seq);
    expect(await builds.eventsAfter(build.id, closed.seq)).toEqual([]);
    expect((await builds.setStatus(build.id, "overview", "ready")).modules.overview).toBe("failed");
    expect((await builds.status(build.id)).modules.overview).toBe("failed");

    /* A module still running moves as before, one number up. */
    const moving = await builds.setStatus(build.id, "security", "building");
    expect(moving.modules.security).toBe("building");
    expect(moving.seq).toBe(closed.seq + 1);
  });

  it("a job that starts after its build was closed reads nothing and publishes nothing", async () => {
    const { builds } = api.runtime;
    const { build } = await builds.createBuild({ caseId: "0142", sessionId: null, mint: MINT, faults: {} });
    await builds.setStatus(build.id, "holders", "failed");
    const read: ModuleId[] = [];
    const published: unknown[] = [];
    const source: ModuleSource = {
      read: async module => {
        read.push(module);
        throw new Error("a closed build's module must not be read");
      },
    };
    const runner = new ModuleRunner({
      builds,
      bus: { publish: async (change: unknown) => void published.push(change) } as unknown as StatusBus,
      source,
      buildMs: {} as Record<ModuleId, number>,
      timeScale: 1,
      simulateLatency: false,
      moduleTimeoutMs: 5_000,
      log: () => undefined,
    });
    const ended = await runner.run({ buildId: build.id, caseId: build.caseId, module: "holders", enqueuedAt: Date.now() });
    expect(ended).toBe("failed");
    expect(read).toEqual([]);
    expect(published).toEqual([]);
    expect((await builds.status(build.id)).modules.holders).toBe("failed");
  });
});
