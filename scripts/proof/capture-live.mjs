/* Signed-out, read-only capture of the deployed application. This script writes local artifacts only. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const repo = new URL("../../", import.meta.url);
const requireApi = createRequire(new URL("api/package.json", repo));
const { chromium } = requireApi("playwright");
const origin = "https://sniffer.mmrzz.com";
const caseId = "ifcred9501am";
const folder = new URL("output/long-tail/", repo);
await mkdir(folder, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce", acceptDownloads: true, serviceWorkers: "block",
});
const file = name => fileURLToPath(new URL(name, folder));
const capture = {};
const blocked = [];
await context.addInitScript(() => Object.defineProperty(navigator, "sendBeacon", { value: () => true }));
await context.route("**/*", route => {
  const request = route.request();
  if (!["GET", "HEAD"].includes(request.method())) {
    blocked.push(request.method());
    return route.abort();
  }
  return route.continue();
});
const page = await context.newPage();
const errors = [];
page.on("pageerror", error => errors.push(error.message));
async function read(path) {
  const response = await context.request.get(origin + path, { failOnStatusCode: true });
  const answer = await response.json();
  assert(answer.ok, path);
  return answer;
}
async function open(view) {
  await page.goto(`${origin}/?case=${caseId}#${view}`, { waitUntil: "domcontentloaded" });
  await page.locator(`#app-main[data-route='GET /cases/${caseId}/modules/${view}']`).waitFor({ timeout: 40000 });
  await page.evaluate(() => document.fonts.ready);
}
async function shot(name) {
  await page.screenshot({ path: file(name), animations: "disabled" });
}

try {
  const kase = await read(`/api/cases/${caseId}`);
  const build = kase.meta.build_id;
  const pin = `?build_id=${encodeURIComponent(build)}`;
  const dep = await read(`/api/cases/${caseId}/modules/deployer${pin}`);
  const overview = await read(`/api/cases/${caseId}/modules/overview${pin}`);
  const citation = await read(`/api/cases/${caseId}/evidence/E-63${pin}`);
  assert.equal(dep.meta.build_id, build);
  assert.equal(overview.meta.build_id, build);
  assert.equal(citation.meta.build_id, build);
  assert(dep.meta.sources.includes("coingecko"));
  const launch = dep.data.launches.find(row => row.token === ":3" && row.chart);
  assert(launch, "recorded launch chart");
  await open("overview");
  await page.getByText(kase.data.mint, { exact: true }).first().waitFor();
  await shot("01-token.png");

  await open("deployer");
  await page.getByText(dep.data.pattern.text, { exact: true }).first().waitFor();
  await page.getByText("Data by Coingecko API", { exact: false }).first().waitFor();
  await shot("02-deployer.png");

  const launchPanel = page.locator(".panel.launches");
  await launchPanel.waitFor();
  await launchPanel.evaluate(element => element.scrollIntoView({ block: "start" }));
  const launchRow = launchPanel.locator("li").filter({ has: page.getByRole("link", { name: ":3 pool on GeckoTerminal", exact: true }) });
  assert.equal(await launchRow.getByRole("link").getAttribute("href"), launch.chart.pool_url);
  await shot("03-launches.png");

  const evidenceButton = page.locator("[data-ev=E-63]").first();
  await evidenceButton.click();
  const drawer = page.locator("#drawer");
  await drawer.getByText("E-63", { exact: false }).first().waitFor();
  const signature = citation.data.signatures?.[0] ?? citation.data.ref;
  await drawer.getByRole("link").filter({ hasText: /Solscan/i }).first().waitFor();
  assert(await drawer.locator(`a[href$="/${signature}"]`).count() > 0, "the rendered evidence links to the captured transaction");
  await shot("04-evidence.png");

  await page.goto(`${origin}/#proof`, { waitUntil: "domcontentloaded" });
  const historical = page.locator("figure").filter({ hasText: "A real study snapshot" });
  await historical.waitFor();
  await historical.evaluate(element => element.scrollIntoView({ block: "center" }));
  await shot("06-recorded-study.png");

  await open("deployer");
  capture.download = null;
  let downloaded;
  const pending = page.waitForEvent("download", { timeout: 210000 });
  const openExport = page.locator("#export-btn");
  await openExport.click();
  const dialog = page.getByRole("dialog", { name: "Export report" });
  if (await dialog.isVisible()) await dialog.getByRole("button", { name: /forensic report/i }).click();
  await shot("05-export.png");
  try {
    downloaded = await pending;
    await downloaded.saveAs(file("production-export.pdf"));
    assert((await readFile(file("production-export.pdf"))).subarray(0, 5).toString() === "%PDF-");
    capture.download = { name: downloaded.suggestedFilename(), file: "production-export.pdf" };
  } catch (error) {
    capture.downloadError = error.message.split("\n")[0];
  }
  const after = await read(`/api/cases/${caseId}`);
  assert.equal(after.meta.build_id, build);
  assert.deepEqual(errors, []);
  const output = {
    ...capture, origin, caseId, mint: kase.data.mint, build,
    capturedAt: new Date().toISOString(), readAt: dep.meta.read_at,
    pattern: dep.data.pattern.text, launchRows: dep.data.launches.length,
    chartRows: dep.data.launches.filter(l => l.chart).length,
    citedRecord: citation.data.id, signature, launch, blockedWrites: blocked.length,
    evidenceText: citation.data.text,
  };
  await writeFile(file("capture.json"), JSON.stringify(output, null, 2) + "\n");
  console.log(`Verified ${caseId}, build ${build}; report download: ${capture.download?.file || "unavailable"}.`);
} finally {
  await browser.close();
}
