/* Capture the real UI against frozen public responses. All provider/internet requests are blocked. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { execFileSync } from "node:child_process";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const web = `${repo}web`;
const out = `${web}/public/proof`;
const scratch = `${repo}build/proof`;
const requireWeb = createRequire(`${web}/package.json`);
const requireApi = createRequire(`${repo}api/package.json`);
const { createServer } = await import(requireWeb.resolve("vite"));
const { chromium } = requireApi("playwright");
const study = JSON.parse(await readFile(`${out}/study.json`, "utf8"));
const videoEnabled = !process.argv.includes("--stills-only");
await mkdir(scratch, { recursive: true });

const sheetCss = `body{margin:0}.replay-sheet{max-width:1240px;margin:0 auto;padding:52px 48px 34px}.replay-eyebrow{font-size:12px;color:#9a9e9c;letter-spacing:.08em;text-transform:uppercase;margin-bottom:22px}.replay-sheet h1{font-size:32px}.replay-intro{max-width:96ch;color:#9a9e9c;margin:18px 0}.replay-limit{border-left:2px solid #6fd3c7;padding:10px 16px;font-size:14px;margin:22px 0}.replay-markets{display:grid;grid-template-columns:1fr 1fr;gap:20px}.replay-markets article{border:1px solid #343837;padding:20px;min-width:0}.replay-row{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:12px}.replay-row h2{font-size:20px}.replay-mint{font-size:11px;color:#9a9e9c;overflow-wrap:anywhere;margin:10px 0}.replay-markets a{font-size:12px;color:#6fd3c7}.replay-foot{font-size:12px;color:#9a9e9c;margin-top:22px;max-width:120ch}`;
const server = await createServer({
  root: web, configFile: `${web}/vite.config.js`,
  server: { host: "127.0.0.1", port: 5194, strictPort: true },
  resolve: { dedupe: ["react", "react-dom"] },
  plugins: [{ name: "local-proof-sheets", configureServer(vite) {
    vite.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith("/__proof/")) return next();
      const content = req.url.startsWith("/__proof/report")
        ? `<main style="height:100vh;display:grid;place-items:center;background:#222"><img alt="Market replay PDF rendered to a page" style="height:92vh;max-width:95vw;object-fit:contain" src="/@fs/${scratch}/market-report-1.png"></main>`
        : `<div id="root"></div><script type="module" src="/@fs/${repo}scripts/proof/markets.jsx"></script>`;
      const html = await vite.transformIndexHtml(req.url, `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Sniffer - local proof capture</title><style>${sheetCss}</style></head><body>${content}</body></html>`);
      res.setHeader("Content-Type", "text/html");
      res.end(html);
    });
  } }],
});
await server.listen();
const origin = "http://127.0.0.1:5194";
const browser = await chromium.launch();
const errors = [];

async function configure(context) {
  await context.route("**/*", async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.hostname !== "127.0.0.1") return route.abort();
    if (!url.pathname.startsWith("/__recorded_api/")) return route.continue();
    assert.equal(request.method(), "GET", "the historical capture only reads");
    let data;
    if (url.pathname.endsWith("/launch-survival/tokens")) {
      let items = study.tokens;
      const pad = url.searchParams.get("launchpad"), outcome = url.searchParams.get("outcome"), bucket = url.searchParams.get("deployers");
      if (pad) items = items.filter(t => t.launchpad === pad);
      if (outcome) items = items.filter(t => outcome === "faded7" ? t.trading.d7 === false : t.trading[outcome] === true);
      if (bucket) items = items.filter(t => t.earlier_launches_7d !== null && (bucket === "0" ? t.earlier_launches_7d === 0 : bucket === "1-9" ? t.earlier_launches_7d >= 1 && t.earlier_launches_7d <= 9 : t.earlier_launches_7d >= 10));
      const cursor = url.searchParams.get("cursor"), limit = Number(url.searchParams.get("limit") ?? 20);
      const offset = cursor ? items.findIndex(t => t.mint === cursor) + 1 : 0;
      const page = items.slice(offset, offset + limit);
      data = { items: page, next_cursor: offset + limit < items.length ? page.at(-1).mint : null };
    } else if (url.pathname.endsWith("/launch-survival")) {
      assert(!url.searchParams.get("at") || url.searchParams.get("at") === "2026-12-03", "only the frozen date is available");
      data = study.picture;
    } else throw new Error(`Unexpected capture API route: ${url.pathname}`);
    await route.fulfill({ json: { ok: true, data, error: null, meta: { read_at: study.picture.taken_at, sources: ["coingecko", "helius-history"], route: `GET ${url.pathname.replace("/__recorded_api", "")}` } } });
  });
  await context.addInitScript(() => {
    if (location.pathname === "/launchpads") globalThis.THREADLINE_API_BASE = "/__recorded_api";
  });
}

async function banner(page, text) {
  await page.evaluate(text => {
    let el = document.getElementById("capture-provenance");
    if (!el) {
      el = document.createElement("div"); el.id = "capture-provenance";
      Object.assign(el.style, { position: "fixed", top: "0", left: "0", right: "0", zIndex: "1000", background: "#111817", color: "#cce9e4", borderBottom: "1px solid #49645e", padding: "12px 24px", font: "13px/1.5 monospace" });
      document.body.append(el); document.body.style.paddingTop = "45px";
    }
    el.textContent = text;
  }, text);
}
const studyBanner = "HISTORICAL RUN / 03 DEC 2026 16:27 UTC / four counted hours; no launchpad-wide inference / local UI reading frozen responses";

try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  await configure(context);
  const page = await context.newPage();
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(`${origin}/launchpads?at=2026-12-03`);
  await page.locator(".study-hero-n").waitFor();
  assert.equal(await page.locator(".study-hero-n").textContent(), "0.7%");
  await banner(page, studyBanner);
  await page.screenshot({ path: `${out}/study.png` });
  const day7 = page.getByRole("row", { name: /pump\.fun/ }).getByRole("button", { name: /pump.fun still trading at day 7/ });
  await day7.click();
  await page.locator("#study-tokens li").first().waitFor();
  assert.equal(await page.locator("#study-tokens li").count(), 1);
  const pool = await page.locator("#study-tokens").getByRole("link", { name: "pool ↗" }).getAttribute("href");
  assert.equal(pool, study.tokens.find(t => t.trading.d7).pool_url);
  await page.locator("#study-tokens").evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 80));
  await page.screenshot({ path: `${out}/tokens.png` });
  await page.goto(`${origin}/__proof/markets`);
  await page.locator(".replay-markets .spark").first().waitFor();
  assert.equal(await page.locator(".replay-markets .spark").count(), 4);
  await page.screenshot({ path: `${out}/markets.png` });
  await writeFile(`${out}/markets-replay.pdf`, Buffer.from(await page.evaluate(() => window.makeProofPdf())));
  execFileSync("python3", [`${repo}scripts/proof/render-pdfs.py`, `${out}/markets-replay.pdf`, `${scratch}/market-report`]);

  await page.goto(`${origin}/?case=0142#summary`);
  await page.locator("#app-main[data-route='GET /cases/0142/modules/summary']").waitFor();
  const pdf = await page.evaluate(async () => {
    const { buildCaseReport } = await import("/src/lib/report.js");
    const { api } = await import("/src/contract.js");
    return Array.from((await buildCaseReport(api, { caseId: "0142", demo: true, url: "https://sniffer.mmrzz.com" })).bytes);
  });
  await writeFile(`${out}/demo-case.pdf`, Buffer.from(pdf));
  execFileSync("python3", [`${repo}scripts/proof/render-pdfs.py`, `${out}/demo-case.pdf`, `${scratch}/demo-report`]);
  await context.close();
  console.log("Captured three screens, generated both PDFs, and checked the token behind the day-7 figure.");

  if (videoEnabled) {
    const videoContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce", recordVideo: { dir: scratch, size: { width: 1440, height: 1000 } } });
    await configure(videoContext);
    const movie = await videoContext.newPage();
    movie.on("pageerror", e => errors.push(e.message));
    const subtitle = async text => movie.evaluate(text => {
      let el = document.getElementById("capture-caption");
      if (!el) {
        el = document.createElement("div"); el.id = "capture-caption";
        Object.assign(el.style, { position: "fixed", left: "24px", right: "24px", bottom: "24px", zIndex: "1001", background: "rgba(0,0,0,.95)", color: "#fff", border: "1px solid #7d817f", padding: "18px 28px", font: "20px/1.45 monospace", textAlign: "center" });
        document.body.append(el);
      }
      el.textContent = text;
    }, text);
    const cues = [];
    const begun = Date.now();
    async function hold(seconds, text) {
      const start = (Date.now() - begun) / 1000;
      await subtitle(text);
      cues.push({ start, end: start + seconds, text });
      await new Promise(resolve => setTimeout(resolve, seconds * 1000));
    }
    await movie.goto(`${origin}/launchpads?at=2026-12-03`);
    await movie.locator(".study-hero-n").waitFor();
    await banner(movie, studyBanner);
    await hold(12, "Solana says who launched what. CoinGecko says what happened to each market. This is a saved run from 3 December.");
    await movie.locator("#study-table").evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 80));
    await hold(12, "6,285 pump.fun launches counted. 158 followed; 150 traded. One of those 150 still traded at day 7: 0.7%, with a 95% interval of 0.1–3.7%.");
    await movie.getByRole("row", { name: /pump\.fun/ }).getByRole("button", { name: /pump.fun still trading at day 7/ }).click();
    await movie.locator("#study-tokens li").first().waitFor();
    await movie.locator("#study-tokens").evaluate(el => window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - 80));
    await hold(13, "Click the figure to open its token. The pool link and dated market history make the number inspectable.");
    await hold(9, "This is a four-hour trial, not a launchpad-wide result. Other captured launchpads have no followed outcomes here; creator lookbacks are incomplete.");
    await movie.goto(`${origin}/__proof/markets`);
    await movie.locator(".replay-markets .spark").first().waitFor();
    await hold(17, "These four independent markets replay real responses recorded on 2 December. Existing readers calculate the peaks and activity; the same chart component draws them. No shared deployer is claimed.");
    await movie.goto(`${origin}/__proof/report`);
    await movie.locator("img").waitFor();
    await hold(12, "The PDF uses the case report's existing chart renderer. It identifies this as a technical replay, with source links and the recording date.");
    await movie.goto(`${origin}/?case=0142#summary`);
    await movie.locator("#app-main[data-route='GET /cases/0142/modules/summary']").waitFor();
    const remaining = Math.max(1, 91 - (Date.now() - begun) / 1000);
    await hold(remaining, "The hosted site remains a fictional interactive demo. Watch the historical runs, inspect their evidence, or reproduce them locally. No wallet is needed to inspect these proofs.");
    const recording = movie.video();
    await videoContext.close();
    const source = await recording.path();
    execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", "-i", source, "-t", "90", "-vf", "fps=25", "-c:v", "libx264", "-crf", "23", "-preset", "medium", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", `${out}/walkthrough.mp4`]);
    const stamp = seconds => new Date(Math.max(0, Math.min(90, seconds)) * 1000).toISOString().slice(11, 23);
    await writeFile(`${out}/walkthrough.vtt`, "WEBVTT\n\n" + cues.filter(c => c.start < 90).map(c => `${stamp(c.start)} --> ${stamp(c.end)}\n${c.text}\n`).join("\n"));
    await writeFile(`${out}/transcript.txt`, "SNIFFER / 90-SECOND WALKTHROUGH\nHistorical runs and an offline technical replay. No audio.\n\n" + cues.map(c => `${stamp(c.start)}\n${c.text}\n`).join("\n"));
    console.log("Recorded the walkthrough and encoded 90 seconds with captions, no audio.");
  }
  assert.deepEqual(errors, [], "no browser runtime errors");
} finally {
  await browser.close();
  await server.close();
}
