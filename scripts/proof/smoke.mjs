/* Exercise the built, API-less public journey at desktop and phone sizes. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const requireWeb = createRequire(`${repo}web/package.json`);
const requireApi = createRequire(`${repo}api/package.json`);
const { preview } = await import(requireWeb.resolve("vite"));
const { chromium } = requireApi("playwright");
const server = await preview({ root: `${repo}web`, configFile: `${repo}web/vite.config.js`, preview: { host: "127.0.0.1", port: 5195, strictPort: true } });
const origin = "http://127.0.0.1:5195";
const browser = await chromium.launch();
const errors = [], broken = [], apiCalls = [];
await mkdir(`${repo}build/proof`, { recursive: true });
try {
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 375, height: 812 }]) {
    const context = await browser.newContext({ viewport, reducedMotion: "reduce", isMobile: viewport.width === 375, hasTouch: viewport.width === 375 });
    await context.route("**/*", route => new URL(route.request().url()).hostname === "127.0.0.1" ? route.continue() : route.abort());
    const page = await context.newPage();
    page.on("pageerror", e => errors.push(e.message));
    page.on("request", req => { if (new URL(req.url()).pathname.startsWith("/api/")) apiCalls.push(req.url()); });
    page.on("response", res => { if (res.status() >= 400 && new URL(res.url()).hostname === "127.0.0.1") broken.push(`${res.status()} ${res.url()}`); });
    await page.goto(`${origin}/#proof`);
    await page.getByRole("heading", { name: "See what the code reads." }).waitFor();
    await page.locator("#proof").scrollIntoViewIfNeeded();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, "proof fits viewport");
    await page.screenshot({ path: `${repo}build/proof/public-${viewport.width}.png` });
    const files = await page.locator("#proof a[href^='proof/']").evaluateAll(links => [...new Set(links.map(a => a.href))]);
    for (const file of files) assert.equal((await context.request.get(file)).status(), 200, file);
    await page.locator("#proof video").evaluate(video => video.play());
    await page.waitForFunction(() => document.querySelector("#proof video").currentTime > 0.3);
    await page.locator("#proof video").evaluate(video => video.pause());
    await page.goto(`${origin}/proof/reproduce.html`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0, "guide fits viewport");
    for (const path of ["/launchpads", "/launchpads/"]) {
      await page.goto(`${origin}${path}`);
      await page.getByText("This static preview has no study API.").waitFor();
      await page.getByRole("link", { name: /See the real historical run/ }).click();
      await page.getByRole("heading", { name: "See what the code reads." }).waitFor();
      assert.equal(new URL(page.url()).pathname, "/");
      assert.equal(new URL(page.url()).hash, "#proof");
    }
    await page.goto(origin);
    await page.locator("#gate-proof").waitFor();
    const box = await page.locator("#gate-proof").boundingBox();
    assert(box && box.y + box.height <= viewport.height, "proof entry is on the first screen");
    await page.locator("#enter-example").click();
    await page.locator("#app-main[data-route='GET /cases/0142/modules/summary']").waitFor();
    const download = page.waitForEvent("download");
    await page.keyboard.press("x");
    const dialog = page.getByRole("dialog", { name: "Export report" });
    const format = viewport.width === 1440 ? "Executive" : "Forensic";
    await dialog.getByRole("button", { name: new RegExp(`${format} report`) }).click();
    const file = await download;
    assert.match(file.suggestedFilename(), new RegExp(`^sniffer-case-0142-.*-${format.toLowerCase()}\\.pdf$`));
    await file.saveAs(`${repo}build/proof/download-${viewport.width}.pdf`);
    await context.close();
  }
  assert.deepEqual(errors, [], "no browser runtime errors");
  assert.deepEqual(broken, [], "no broken local resources");
  assert.deepEqual(apiCalls, [], "the published proof needs no API");
  await writeFile(`${repo}build/proof/smoke.json`, JSON.stringify({ viewports: [1440, 375], errors, broken, apiCalls, video_played: true, pdf_downloads: 2 }, null, 2));
  console.log("Built site: desktop and phone fit; video plays; all proof links work; both study paths return to proof; fictional PDF downloads; no API calls or browser errors.");
} finally {
  await browser.close();
  await new Promise(resolve => server.httpServer.close(resolve));
}
