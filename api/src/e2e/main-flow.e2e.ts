import { sign } from "node:crypto";
import type { Server } from "node:http";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";
import { differencesHook } from "../presenters/grain-differences.js";
import { serveWeb } from "../tools/serve-web.js";
import { testWallet } from "../testing/wallet.js";

/*
 * The site as it is deployed (web/dist, the React build), unchanged. With THREADLINE_API_BASE set before
 * it loads, it talks to the API through api/clients/http-api.js; without it, it runs on the mock.
 * web/ is only read. A real browser runs the main flow against the API: create a case, open a link,
 * open a piece of evidence, add a note, take a snapshot.
 *
 * The markup comparison serves the same site on the mock, with the closed list of differences of
 * presenters/grain-differences.ts applied to its fixture before it renders (a hook the page calls):
 * the engine derives case 0142, so the mock is set to what the engine derives, and the markup must
 * then be identical.
 */

const OTHER_MINT = "So11111111111111111111111111111111111111112";

const serveDist = () => serveWeb({ port: 0, host: "127.0.0.1" });
/** The mock site as the engine sees case 0142: the fixture with the closed list of differences applied. */
const serveEngineMock = () => serveWeb({ port: 0, host: "127.0.0.1", initScript: differencesHook() });

let db: TestDatabase;
let api: TestApi;
let site: { server: Server; url: string };
let mockSite: { server: Server; url: string };
let browser: Browser;

beforeAll(async () => {
  site = await serveDist();
  mockSite = await serveEngineMock();
  db = await createTestDatabase();
  api = await startTestApi({ databaseUrl: db.url, timeScale: 4, corsOrigins: [site.url] });
  browser = await chromium.launch();
});

afterAll(async () => {
  await browser?.close();
  await api?.close();
  await db?.drop();
  site?.server.close();
  mockSite?.server.close();
});

/** The address of case 0142 on the page's own origin: the example opens by its link, like any case. */
function exampleUrl(page: Page): string {
  const url = new URL(page.url());
  url.searchParams.set("case", "0142");
  url.hash = "";
  return url.href;
}

/**
 * From the gate (the first screen) into the example case. The gate asks for the contract first (ADR 0031) and
 * offers no example: case 0142 opens from its link. With the API a wallet can sign in from the gate; on the
 * mock it cannot.
 */
async function enterExample(page: Page, { canSignIn }: { canSignIn: boolean }): Promise<void> {
  await page.locator("#gate-ca").waitFor();
  expect(await page.locator("#gate-connect").count()).toBe(canSignIn ? 1 : 0);
  expect(await page.locator("#enter-example").count()).toBe(0);
  await page.goto(exampleUrl(page));
  await page.locator("#node-overview").waitFor({ state: "attached" });
}

/**
 * Opens a node of the case from its index (#case-index, the redesign's left column). On a phone the index
 * folds into one line: it is opened first.
 */
async function pick(page: Page, module: string): Promise<void> {
  const node = page.locator(`#node-${module}`);
  if (!(await node.isVisible())) await page.click("button[aria-controls='index-list']");
  await node.click();
}

/** The stage's one prompt (Prompt.jsx), opened from its line at the foot: the contract field lives there. */
async function askFor(page: Page, mint: string): Promise<void> {
  const wallet = testWallet();
  await page.exposeFunction("signEvaluatorMessage", (bytes: number[]) => [...sign(null, Buffer.from(bytes), wallet.privateKey)]);
  await page.evaluate(address => {
    Object.assign(globalThis, {
      phantom: { solana: {
        connect: () => ({ publicKey: { toBase58: () => address } }),
        signMessage: async (message: Uint8Array) => ({
          signature: new Uint8Array(await Reflect.get(globalThis, "signEvaluatorMessage")([...message])),
        }),
      } },
    });
  }, wallet.address);
  await page.click("#prompt-btn");
  await page.fill("#ca", mint);
  await page.click("#ca-form button[type=submit]");
  await page.getByRole("dialog", { name: "Connect wallet" }).getByRole("button", { name: "Connect wallet and continue" }).click();
}

async function openSite(page: Page, query = ""): Promise<string[]> {
  const problems: string[] = [];
  page.on("pageerror", error => problems.push(`page error: ${error.message}`));
  page.on("console", message => {
    /* The browser itself logs every 4xx answer ("Failed to load resource"). Contract errors such as
       module_building travel with their HTTP status, so those lines are expected; anything else is not. */
    const expected = /^Failed to load resource: the server responded with a status of 4\d\d/.test(message.text());
    if (message.type() === "error" && !expected) problems.push(`console: ${message.text()}`);
  });
  await page.addInitScript(base => {
    (globalThis as { THREADLINE_API_BASE?: string }).THREADLINE_API_BASE = base;
  }, api.url);
  await page.goto(`${site.url}/${query}`);
  await enterExample(page, { canSignIn: true });
  return problems;
}

const MODULE_IDS = ["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"];

/** The rendered module, as the user sees it. */
async function renderModule(page: Page, module: string): Promise<string> {
  await pick(page, module);
  /* Browser-side code goes as strings: this project compiles without the DOM library. */
  await page.waitForFunction(
    /* The route is kept in data-route on the module's body, not shown (audit of 2026-11-17). */
    `document.getElementById("app-main")?.dataset.route === ${JSON.stringify(`GET /cases/0142/modules/${module}`)}`,
  );
  await page.waitForLoadState("networkidle");
  /* The summary's "case in short" (#case-signals, and its "still to check" list after the columns, .sig-after)
     comes from its own route, GET /cases/{id}/signals (C26), which the mock does not serve: the mock derives a
     shorter one from the modules, and the API's arrives whenever it arrives. Both are emptied before comparing. */
  const html = String(
    await page.evaluate(
      `(() => { const m = document.getElementById("app-main")?.cloneNode(true); if (!m) return ""; m.querySelectorAll("#case-signals, .sig-after").forEach(n => n.replaceChildren()); return m.innerHTML; })()`,
    ),
  );
  /* And the API's payloads carry each short address's full form (C01, the `addresses` map), so a known wallet
     can be copied; the mock (frozen with data.js) has no map. The copy control is reduced to the short form it
     shows, which must be the same on both. */
  return html.replace(/<span role="button" tabindex="0" class="wallet-copy"[^>]*>([^<]*)<span class="wallet-said" aria-hidden="true"><\/span><\/span>/g, "$1");
}

describe("web/dist looks the same with the mock and with the API", () => {
  it("renders every module with identical markup", async () => {
    const withMock = await (await browser.newContext()).newPage();
    await withMock.goto(`${mockSite.url}/`);
    await enterExample(withMock, { canSignIn: false });
    const withApi = await (await browser.newContext()).newPage();
    await openSite(withApi);

    for (const module of MODULE_IDS) {
      const expected = await renderModule(withMock, module);
      const actual = await renderModule(withApi, module);
      expect(actual, `${module} renders differently`).toBe(expected);
    }
    expect(await withApi.textContent("#motd-status")).toBe(await withMock.textContent("#motd-status"));
  });
});

describe("web/dist with http-api.js against the API", () => {
  it("runs the main flow: case, link, evidence, note, snapshot", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const apiCalls: string[] = [];
    page.on("request", request => {
      if (request.url().startsWith(api.url)) apiCalls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    });
    const problems = await openSite(page);

    /* The page talks to the API, not to the mock (the React build has no global api to inspect). */
    await expect.poll(() => apiCalls).toContain("GET /cases/0142");

    /* Create a case and watch it build over the stream. */
    /* In demo mode any mint builds case 0142: the MOTD says it is reading, then that all nine modules are read. */
    await askFor(page, OTHER_MINT);
    await expect.poll(() => page.textContent("#motd-status")).toMatch(/^READING/);
    await page.waitForFunction(`document.getElementById("motd-status")?.textContent?.startsWith("9/9 READ")`, null, {
      timeout: 20_000,
    });
    expect(apiCalls).toContain("GET /cases/0142/events");

    /* Open a link of the holder map. */
    await pick(page, "holders");
    await page.locator("#edge-list button[data-link='w2-w4']").click();
    await expect.poll(() => page.textContent("#why")).toContain("Sent 1.2% of supply directly");
    expect(apiCalls).toContain("GET /cases/0142/links/w2-w4");

    /* Open a piece of evidence. */
    await page.locator("#why button.ev[data-ev='E-16']").first().click();
    /* The drawer opens at once and says it is reading; the citation comes with the evidence. */
    await page.locator("#drawer #cite-text").waitFor();
    expect(await page.textContent("#drawer-title")).toMatch(/^Evidence E-16( · (transaction|social capture))?$/);
    expect(await page.textContent("#drawer")).toContain("Holder connections");
    await page.click("#drawer-close");

    /* Add a note and take a snapshot. */
    await pick(page, "cases");
    const note = `seen in the browser ${Date.now()}`;
    await page.fill("#note-text", note);
    await page.click("#note-form button[type=submit]");
    await expect.poll(() => page.textContent("#app-main")).toContain(note);
    await page.click("#snap-btn");
    await expect.poll(() => page.locator("#snap-pick option").count()).toBe(2);
    expect(await page.locator("#snap-pick option").last().textContent()).toContain("you");

    /* A reload keeps the session: the note is still there. The URL names the case and the node, and a link
       to a case skips the gate (App.jsx), so the reload lands on the case. */
    await page.reload();
    await page.locator("#node-cases").waitFor({ state: "attached" });
    await pick(page, "cases");
    await expect.poll(() => page.textContent("#app-main")).toContain(note);

    expect(problems).toEqual([]);
    await context.close();
  });

  it("shows a forced failure as the front's failed state and keeps the rest working", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const problems = await openSite(page, "?demo-fault=security=failed");
    await askFor(page, OTHER_MINT);
    await expect
      .poll(() => page.locator("#node-security .glyph").getAttribute("data-status"), { timeout: 20_000 })
      .toBe("failed");
    await pick(page, "security");
    await expect.poll(() => page.textContent("#app-main")).toContain("could not be read on this attempt");
    await pick(page, "overview");
    /* The rest still reads: the overview shows the token's mint, the case bar its name. */
    await expect.poll(() => page.textContent("#app-main")).toContain("7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump");
    await expect.poll(() => page.textContent("#case-bar")).toContain("Grain");
    expect(problems).toEqual([]);
    await context.close();
  });
});

describe("web/dist on a phone (375 px wide)", () => {
  it("the gate and the case fit the screen: no sideways scroll, the contract field in view", async () => {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.addInitScript(base => {
      (globalThis as { THREADLINE_API_BASE?: string }).THREADLINE_API_BASE = base;
    }, api.url);
    await page.goto(`${site.url}/`);
    await page.locator("#gate-ca").waitFor();
    const overflow = () => page.evaluate(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    expect(await overflow()).toBe(0);
    /* The way in is on the first screen, not under the mark's animation. */
    const box = await page.locator("#gate-ca").boundingBox();
    expect(box).not.toBeNull();
    expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(812);
    await page.goto(exampleUrl(page));
    await page.locator("#node-overview").waitFor({ state: "attached" });
    expect(await overflow()).toBe(0);
    await pick(page, "holders");
    await page.locator("#edge-list").waitFor();
    expect(await overflow()).toBe(0);
    await context.close();
  });
});
