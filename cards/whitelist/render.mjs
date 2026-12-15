/* Renders the whitelist kit for X from studio.html: profile pictures, headers, posts and the promo video.
     node cards/whitelist/render.mjs stills [--only=post-rules] [--url=sniffer.mmrzz.com]
     node cards/whitelist/render.mjs video [wide|tall] [--url=…]
   Output: cards/out/whitelist/, or --out=<folder>. The page is served from the repo through a routed origin (no server), so the
   art comes from the app's own modules. The video's sound is the original score in cards/whitelist/score.py. */
import { spawn, execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";

const repo = fileURLToPath(new URL("../../", import.meta.url));
const { chromium } = createRequire(join(repo, "api/package.json"))("playwright");

const args = process.argv.slice(2);
const flag = name => args.find(a => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=");
const out = flag("out") || join(repo, "cards/out/whitelist");
const mode = args[0] || "stills";
const url = flag("url") || "sniffer.mmrzz.com";
const only = flag("only");

const ORIGIN = "http://studio.local";
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".ttf": "font/ttf", ".woff2": "font/woff2" };

/* LOGO lives in a .jsx file the browser cannot import: serve its array as a module of its own. */
async function logoModule() {
  const src = await readFile(join(repo, "web/src/components/Logotype.jsx"), "utf8");
  const m = src.match(/export const LOGO = (\[[\s\S]*?\]);/);
  if (!m) throw new Error("LOGO not found in Logotype.jsx");
  return `export const LOGO = ${m[1]};\n`;
}

async function open(browser, { kind, w, h, scale = 1 }) {
  const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale, reducedMotion: "no-preference" });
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
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
  await page.goto(`${ORIGIN}/cards/whitelist/studio.html?kind=${kind}&w=${w}&h=${h}&url=${encodeURIComponent(url)}`);
  await page.waitForFunction(() => window.ready).catch(() => {});
  await page.evaluate(() => window.ready);
  if (errors.length) throw new Error(`${kind}: ${errors.join("; ")}`);
  return { page, context };
}

/* name, kind, CSS size, scale. Posts are drawn at 1920×1080 / 1080×1350 and exported at 2x the size X shows. */
const STILLS = [
  ["sniffer_pfp_cat_1000.png", "pfp-cat", 1000, 1000, 1],
  ["sniffer_pfp_s_1000.png", "pfp-s", 1000, 1000, 1],
  ["sniffer_pfp_nose_1000.png", "pfp-nose", 1000, 1000, 1],
  ["sniffer_header_1500x500.png", "banner", 1500, 500, 1],
  ["sniffer_header_whitelist_1500x500.png", "banner-wl", 1500, 500, 1],
  ...["announce", "findings", "rules", "spot"].flatMap((p, i) => [
    [`sniffer_post_${i + 1}_${p}_16x9.png`, `post-${p}`, 1920, 1080, 3200 / 1920],
    [`sniffer_post_${i + 1}_${p}_4x5.png`, `post-${p}`, 1080, 1350, 2]
  ])
];

async function stills() {
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [name, kind, w, h, scale] of STILLS) {
    if (only && kind !== only && name !== only) continue;
    const { page, context } = await open(browser, { kind, w, h, scale });
    await page.screenshot({ path: join(out, name) });
    await context.close();
    console.log(name);
  }
  await browser.close();
}

const run = (cmd, argv, opts = {}) => execFileSync(cmd, argv, { stdio: ["ignore", "inherit", "inherit"], ...opts });

async function video(fmt) {
  await mkdir(out, { recursive: true });
  const [w, h] = fmt === "tall" ? [1080, 1350] : [1920, 1080];
  const fps = 30;
  const browser = await chromium.launch();
  const { page } = await open(browser, { kind: "video", w, h });
  const { duration, bpm, spans, cuts } = await page.evaluate(() =>
    ({ duration: window.DURATION, bpm: window.BPM, spans: window.BEAT_SPANS, cuts: window.CUTS }));

  const bed = join(out, "sniffer_whitelist_bed.wav");
  run("python3", [join(repo, "cards/whitelist/score.py"), bed, String(duration), String(bpm), JSON.stringify(spans), JSON.stringify(cuts)]);

  const file = join(out, `sniffer_whitelist_promo_${fmt === "tall" ? "4x5_1080x1350" : "16x9_1920x1080"}.mp4`);
  const ff = spawn("ffmpeg", ["-v", "error", "-y", "-f", "image2pipe", "-framerate", String(fps), "-c:v", "png", "-i", "-",
    "-i", bed, "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-preset", "slow", "-crf", "17", "-pix_fmt", "yuv420p",
    "-profile:v", "high", "-level", "4.1", "-r", String(fps), "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
    "-movflags", "+faststart", "-shortest", file], { stdio: ["pipe", "inherit", "inherit"] });
  const done = new Promise((res, rej) => ff.on("close", c => (c === 0 ? res() : rej(new Error(`ffmpeg ${c}`)))));

  const frames = Math.round(duration * fps);
  for (let i = 0; i < frames; i++) {
    await page.evaluate(t => window.renderAt(t), i / fps);
    const png = await page.screenshot({ type: "png" });
    if (!ff.stdin.write(png)) await new Promise(r => ff.stdin.once("drain", r));
    if (i % 150 === 0) console.log(`${fmt} ${i}/${frames}`);
  }
  ff.stdin.end();
  await done;
  await browser.close();
  console.log(file);
}

/* One frame of the video at t seconds, for checking a layout: preview wide 12.5 */
async function preview(fmt, t) {
  const [w, h] = fmt === "tall" ? [1080, 1350] : [1920, 1080];
  const browser = await chromium.launch();
  const { page } = await open(browser, { kind: "video", w, h });
  await page.evaluate(x => window.renderAt(x), t);
  const path = join(out, "_preview", `${fmt}_${String(t).replace(".", "_")}.png`);
  await mkdir(join(out, "_preview"), { recursive: true });
  await page.screenshot({ path });
  await browser.close();
  console.log(path);
}

if (mode === "stills") await stills();
else if (mode === "video") for (const f of args[1] && !args[1].startsWith("--") ? [args[1]] : ["wide", "tall"]) await video(f);
else if (mode === "preview") for (const t of args.slice(2).filter(a => !a.startsWith("--"))) await preview(args[1], Number(t));
else throw new Error(`unknown mode ${mode}`);
