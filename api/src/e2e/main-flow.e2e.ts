import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { extname } from "node:path";
import { chromium, type Browser, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDatabase, startTestApi, type TestApi, type TestDatabase } from "../testing/api-harness.js";

/*
 * The site Thiago deploys (web/dist), unchanged, with one file swapped: js/mock-api.js is served as
 * api/clients/http-api.js. web/ is only read. A real browser runs the main flow against the API:
 * create a case, open a link, open a piece of evidence, add a note, take a snapshot.
 */

const DIST = new URL("../../../web/dist/", import.meta.url);
const CLIENT = new URL("../../clients/http-api.js", import.meta.url);
const OTHER_MINT = "So11111111111111111111111111111111111111112";
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml",
};

/** Static server for web/dist; with `swap`, js/mock-api.js is answered with http-api.js. */
function serveDist(swap = true): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
    const file = path === "/" ? "index.html" : path.slice(1);
    if (file.includes("..")) {
      res.writeHead(400).end();
      return;
    }
    const source = swap && file === "js/mock-api.js" ? CLIENT : new URL(file, DIST);
    readFile(source).then(
      body => res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(body),
      () => res.writeHead(404).end(),
    );
  });
  return new Promise(resolve =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : 0;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    }),
  );
}

let db: TestDatabase;
let api: TestApi;
let site: { server: Server; url: string };
let mockSite: { server: Server; url: string };
let browser: Browser;

beforeAll(async () => {
  site = await serveDist();
  mockSite = await serveDist(false);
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
  await page.locator("#app-nav button[data-mod='overview']").waitFor();
  return problems;
}

const MODULE_IDS = ["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"];

/** The rendered module, as the user sees it. */
async function renderModule(page: Page, module: string): Promise<string> {
  await page.click(`#app-nav button[data-mod='${module}']`);
  /* Browser-side code goes as strings: this project compiles without the DOM library. */
  await page.waitForFunction(
    `document.querySelector("#app-main .read-at code")?.textContent === ${JSON.stringify(`GET /cases/0142/modules/${module}`)}`,
  );
  await page.waitForLoadState("networkidle");
  return String(await page.evaluate(`document.getElementById("app-main")?.innerHTML ?? ""`));
}

describe("web/dist looks the same with the mock and with the API", () => {
  it("renders every module with identical markup", async () => {
    const withMock = await (await browser.newContext()).newPage();
    await withMock.goto(`${mockSite.url}/`);
    await withMock.locator("#app-nav button[data-mod='overview']").waitFor();
    const withApi = await (await browser.newContext()).newPage();
    await openSite(withApi);

    for (const module of MODULE_IDS) {
      const expected = await renderModule(withMock, module);
      const actual = await renderModule(withApi, module);
      expect(actual, `${module} renders differently`).toBe(expected);
    }
    expect(await withApi.textContent("#app-status")).toBe(await withMock.textContent("#app-status"));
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

    /* The global api is the HTTP client, not the mock. */
    expect(await page.evaluate("typeof api.DEMO_CASE + ' ' + String(api.createCase).includes('request(')")).toBe("string true");
    await expect.poll(() => apiCalls).toContain("GET /cases/0142");

    /* Create a case and watch it build over the stream. */
    await page.fill("#ca", OTHER_MINT);
    await page.click("#ca-form button[type=submit]");
    await expect.poll(() => page.textContent("#app-ca")).toContain("demo builds case 0142");
    await page.waitForFunction(`document.getElementById("app-status")?.textContent?.startsWith("Case built")`, null, {
      timeout: 20_000,
    });
    expect(apiCalls).toContain("GET /cases/0142/events");

    /* Open a link of the holder map. */
    await page.click("#app-nav button[data-mod='holders']");
    await page.locator("#edge-list button[data-link='w2-w4']").click();
    await expect.poll(() => page.textContent("#why")).toContain("Sent 1.2% of supply directly");
    expect(apiCalls).toContain("GET /cases/0142/links/w2-w4");

    /* Open a piece of evidence. */
    await page.locator("#why button.ev[data-ev='E-16']").first().click();
    await page.locator("#drawer").waitFor();
    expect(await page.textContent("#drawer-title")).toBe("E-16");
    expect(await page.textContent("#drawer")).toContain("Holder connections");
    await page.click("#drawer-close");

    /* Add a note and take a snapshot. */
    await page.click("#app-nav button[data-mod='cases']");
    const note = `seen in the browser ${Date.now()}`;
    await page.fill("#note-text", note);
    await page.click("#note-form button[type=submit]");
    await expect.poll(() => page.textContent("#app-main")).toContain(note);
    await page.click("#snap-btn");
    await expect.poll(() => page.locator("#snap-pick option").count()).toBe(2);
    expect(await page.locator("#snap-pick option").last().textContent()).toContain("you");

    /* A reload keeps the session: the note is still there. */
    await page.reload();
    await page.click("#app-nav button[data-mod='cases']");
    await expect.poll(() => page.textContent("#app-main")).toContain(note);

    expect(problems).toEqual([]);
    await context.close();
  });

  it("shows a forced failure as the front's failed state and keeps the rest working", async () => {
    const context = await browser.newContext();
    const page = await context.newPage();
    const problems = await openSite(page, "?demo-fault=security=failed");
    await page.fill("#ca", OTHER_MINT);
    await page.click("#ca-form button[type=submit]");
    await expect
      .poll(() => page.locator("#tab-security .c").getAttribute("data-status"), { timeout: 20_000 })
      .toBe("failed");
    await page.click("#app-nav button[data-mod='security']");
    await expect.poll(() => page.textContent("#app-main")).toContain("could not be read on this attempt");
    await page.click("#app-nav button[data-mod='overview']");
    await expect.poll(() => page.textContent("#app-main")).toContain("Grain");
    expect(problems).toEqual([]);
    await context.close();
  });
});
