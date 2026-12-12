import type { Server } from "node:http";
import { chromium, type Browser } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { studyLaunches, studyOutcomes } from "../db/schema.js";
import { StudyStore } from "../study/store.js";
import { METHOD_VERSION, summarize } from "../study/summarize.js";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { testWallet } from "../testing/wallet.js";
import { serveWeb } from "../tools/serve-web.js";

/*
 * The launch survival study (ADR 0038, C34) as a visitor sees it: web/dist at /launchpads against the API,
 * no wallet. Followed launches are stored, the picture is taken from them the way the job takes it, and
 * the page leads with its share, opens the tokens behind a figure and fits a phone.
 */

const DAY = 86_400_000;
const POOL = testWallet().address;

let db: TestDatabase;
let api: TestApi;
let site: { server: Server; url: string };
let browser: Browser;

beforeAll(async () => {
  site = await serveWeb({ port: 0, host: "127.0.0.1" });
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, workers: false, corsOrigins: [site.url] });
  browser = await chromium.launch();
  /* 40 pump.fun launches of 2026-11-02, read on 2026-12-03: 4 still trading at day 7, one of them at day 30. */
  const { db: orm } = api.runtime.database;
  const created = (i: number) => new Date(Date.UTC(2026, 10, 2) + i * 60_000);
  const mints = Array.from({ length: 40 }, () => testWallet().address);
  await orm.insert(studyLaunches).values(mints.map((mint, i) => ({
    mint, launchpad: "pump.fun", cohort: "chain" as const, createdAt: created(i), creator: testWallet().address, signature: null,
    pools: [POOL], name: `Token ${i}`, symbol: `T${i}`, sampled: true, source: "helius-history", discoveredAt: created(i),
  })));
  await orm.insert(studyOutcomes).values(mints.map((mint, i) => ({
    mint, state: "history" as const, readAt: new Date("2026-12-03T06:00:00Z"), ageDays: 31, peakUsd: String(1000 + i * 100), peakAt: created(i),
    lastActiveAt: new Date(created(i).getTime() + (i === 0 ? 30 : i < 4 ? 8 : 0) * DAY), activeDays: i < 4 ? 3 : 1,
    tradingD1: i < 4, tradingD7: i < 4, tradingD30: i === 0, graduated: i === 0, path: [[0, 1000], [1, 200]] as [number, number][], pool: POOL,
    source: "coingecko", nextReadAt: null,
  })));
  const store = new StudyStore(orm);
  const takenAt = new Date("2026-12-03T07:00:00Z");
  const picture = summarize({ rows: await store.rows(new Date("2026-11-01T00:00:00Z")), hours: [], samplePermille: { "pump.fun": 25 }, activeVolumePct: 1, takenAt });
  await store.saveSnapshot(picture, takenAt, METHOD_VERSION);
});

afterAll(async () => {
  await browser?.close();
  await api?.close();
  await db?.drop();
  site?.server.close();
});

describe("web/dist at /launchpads against the API", () => {
  it("leads with the day-7 share, and a share opens its tokens with their pool and a way to investigate", async () => {
    const page = await browser.newPage();
    const problems: string[] = [];
    page.on("pageerror", error => problems.push(error.message));
    await page.addInitScript(base => {
      (globalThis as { THREADLINE_API_BASE?: string }).THREADLINE_API_BASE = base;
    }, api.url);
    await page.goto(`${site.url}/launchpads`);
    await page.locator(".study-hero-n").waitFor();
    expect(await page.locator(".study-hero-n").textContent()).toBe("10%");
    expect(await page.getByText("of pump.fun tokens that traded at all had qualifying volume on or after day 7 in the observed window.").count()).toBe(1);
    expect(await page.getByRole("link", { name: "Powered by CoinGecko" }).count()).toBeGreaterThan(0);
    await page.getByRole("button", { name: /pump\.fun qualifying volume on or after day 7/ }).click();
    const tokens = page.locator("#study-tokens li");
    await tokens.first().waitFor();
    expect(await tokens.count()).toBe(4);
    expect(await tokens.first().getByRole("link", { name: "pool ↗" }).getAttribute("href")).toBe(`https://www.geckoterminal.com/solana/pools/${POOL}`);
    expect(await tokens.first().getByRole("link", { name: "investigate" }).getAttribute("href")).toMatch(/^\.\/\?mint=/);
    expect(problems).toEqual([]);
    await page.close();
  });

  it("fits a phone: no sideways scroll, the share in view", async () => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.addInitScript(base => {
      (globalThis as { THREADLINE_API_BASE?: string }).THREADLINE_API_BASE = base;
    }, api.url);
    await page.goto(`${site.url}/launchpads`);
    await page.locator(".study-hero-n").waitFor();
    expect(await page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth")).toBe(0);
    const box = await page.locator(".study-hero-n").boundingBox();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(812);
    await context.close();
  });
});
