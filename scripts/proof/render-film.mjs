/* Draws the Long Tail film and its teaser from film/film.html, frame by frame.
     node scripts/proof/render-film.mjs film|teaser            the picture, without sound, and its timeline
     node scripts/proof/render-film.mjs timeline film|teaser   only the timeline, for the sound
     node scripts/proof/render-film.mjs preview film 3 14.5    one frame per time, to check a layout
   Output: output/long-tail/film/. The page is served from the repo through a routed origin (no server), so the
   art comes from the app's own modules and the captures from output/long-tail/ (capture-live.mjs).
   render-live-demo.py runs this and then adds the sound. */
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const { chromium } = createRequire(join(repo, "api/package.json"))("playwright");
const out = join(repo, "output/long-tail/film");
const ORIGIN = "http://film.local";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".json": "application/json", ".png": "image/png" };
const FPS = 30, WORKERS = 6, W = 1920, H = 1080;

/* LOGO lives in a .jsx file the browser cannot import: serve its array as a module of its own. */
async function logoModule() {
  const src = await readFile(join(repo, "web/src/components/Logotype.jsx"), "utf8");
  const m = src.match(/export const LOGO = (\[[\s\S]*?\]);/);
  if (!m) throw new Error("LOGO not found in Logotype.jsx");
  return `export const LOGO = ${m[1]};\n`;
}

async function open(browser, kind) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const logo = await logoModule();
  await context.route(`${ORIGIN}/**`, async route => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/gen/logo.js") return route.fulfill({ body: logo, contentType: TYPES[".js"] });
    try {
      const body = await readFile(join(repo, decodeURIComponent(path)));
      return route.fulfill({ body, contentType: TYPES[extname(path)] || "application/octet-stream" });
    } catch {
      return route.fulfill({ status: 404, body: "not found" });
    }
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push(e.stack || e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${ORIGIN}/scripts/proof/film/film.html?kind=${kind}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 15000 }).catch(() => {});
  if (errors.length) throw new Error(`${kind}: ${errors.join("; ")}`);
  await page.evaluate(() => window.ready);
  return page;
}

/** Frames [from, to) of the picture, encoded on their own so several can be drawn at once. */
async function part(kind, from, to, file) {
  // a browser of its own: pages of one browser take their screenshots one at a time
  const browser = await chromium.launch();
  const page = await open(browser, kind);
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(FPS), "-c:v", "png", "-i", "-",
    "-c:v", "libx264", "-preset", "medium", "-crf", "16", "-pix_fmt", "yuv420p", "-profile:v", "high", "-level", "4.1",
    "-r", String(FPS), "-g", String(FPS * 2), "-an", file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("close", c => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`)))));
  for (let i = from; i < to; i++) {
    await page.evaluate(t => window.renderAt(t), i / FPS);
    const png = await page.screenshot({ type: "png" });
    if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r));
  }
  ff.stdin.end();
  await done;
  await browser.close();
}

/** What the sound needs to know about the picture: the scenes, their narration, and what lands when. */
async function timelineOf(browser, kind) {
  await mkdir(out, { recursive: true });
  const page = await open(browser, kind);
  const timeline = await page.evaluate(() => ({ duration: window.DURATION, scenes: window.SCENES, sfx: window.SFX }));
  await page.context().close();
  await writeFile(join(out, `${kind}.timeline.json`), JSON.stringify({ kind, fps: FPS, ...timeline }, null, 1));
  return timeline;
}

async function picture(kind) {
  const browser = await chromium.launch();
  const timeline = await timelineOf(browser, kind);

  const frames = Math.round(timeline.duration * FPS);
  const size = Math.ceil(frames / WORKERS);
  const parts = Array.from({ length: WORKERS }, (_, k) => join(out, `${kind}.part${k}.mp4`));
  await browser.close();
  await Promise.all(parts.map((file, k) => part(kind, k * size, Math.min(frames, (k + 1) * size), file)));

  const list = join(out, `${kind}.parts.txt`);
  await writeFile(list, parts.map(p => `file '${p}'\n`).join(""));
  const file = join(out, `${kind}.picture.mp4`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", "-movflags", "+faststart", file], { stdio: "inherit" });
  console.log(`${file} · ${frames} frames · ${timeline.duration} s`);
}

async function preview(kind, times) {
  await mkdir(join(out, "preview"), { recursive: true });
  const browser = await chromium.launch();
  const page = await open(browser, kind);
  for (const t of times) {
    await page.evaluate(x => window.renderAt(x), t);
    const path = join(out, "preview", `${kind}_${t.toFixed(2).padStart(6, "0").replace(".", "_")}.png`);
    await page.screenshot({ path });
    console.log(path);
  }
  console.log(JSON.stringify(await page.evaluate(() => window.SCENES)));
  await browser.close();
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === "preview") await preview(rest[0], rest.slice(1).map(Number));
else if (mode === "timeline") { const browser = await chromium.launch(); await timelineOf(browser, rest[0]); await browser.close(); }
else if (mode === "film" || mode === "teaser") await picture(mode);
else throw new Error("usage: render-film.mjs film|teaser | preview <kind> <seconds…>");
