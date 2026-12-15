import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const repo = new URL("../../", import.meta.url);
const out = new URL("web/public/proof/", repo);
const readJson = async url => JSON.parse(await readFile(url, "utf8"));
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const study = await readJson(new URL("study.json", out));
const replay = await readJson(new URL("markets.json", out));
const pump = study.picture.launchpads.find(p => p.id === "pump.fun");
assert.equal(pump.launched, 6285);
assert.equal(study.tokens.length, 158);
assert.equal(study.tokens.filter(t => t.last_active_at !== null).length, 150);
assert.equal(study.tokens.filter(t => t.trading.d7 === true).length, 1);
assert.equal(pump.trading_traded.d7.pct, 0.7);
assert.equal(pump.trading_traded.d7.low, 0.1);
assert.equal(pump.trading_traded.d7.high, 3.7);
assert(study.tokens.every(t => Date.parse(t.read_at) <= Date.parse(study.provenance.taken_at)));
assert.equal(replay.provenance.network_requests, 0);
assert.equal(replay.provenance.provider_requests_replayed, 8);
assert.equal(replay.markets.length, 4);
assert.equal(replay.provenance.input_sha256, sha(await readFile(new URL(replay.provenance.input_file, repo))));
const sources = [
  "api/src/live/launch-market.ts", "api/src/providers/coingecko.ts", "api/src/providers/helius.ts",
  "api/src/providers/http.ts", "api/src/study/store.ts", "web/src/views/Study.jsx",
  "web/index.html", "web/src/App.jsx", "web/src/styles.css", "web/src/components/Brand.jsx",
  "web/src/components/CaseApp.jsx", "web/src/components/CaseBar.jsx", "web/src/lib/report-layout.js", "web/src/components/Landing.jsx", "web/src/components/Proof.jsx", "web/src/components/Logotype.jsx",
  "assets/fonts/JetBrainsMono-Medium.ttf", "assets/fonts/JetBrainsMono-Regular.ttf",
  "web/src/components/Spark.jsx", "web/src/lib/survival.js", "web/src/lib/report.js", "web/src/lib/pdf.js",
  "web/src/lib/report-executive.js", "web/src/lib/token-identity.js", "web/src/lib/evidence-refs.js", "web/src/lib/ledger.js",
  "scripts/proof/export-study.mjs", "scripts/proof/prepare.mjs", "scripts/proof/markets.jsx",
  "scripts/proof/capture.mjs", "scripts/proof/edit-video.py", "scripts/proof/render-pdfs.py", "scripts/proof/verify.mjs", "scripts/proof/smoke.mjs",
];
const assets = ["study.json", "markets.json", "study.png", "tokens.png", "markets.png", "markets-replay.pdf", "demo-case.pdf", "walkthrough.mp4", "walkthrough-poster.png", "walkthrough.vtt", "transcript.txt", "reproduce.html"];
const sourceHashes = {}, artifactHashes = {};
for (const path of sources) sourceHashes[path] = sha(await readFile(new URL(path, repo)));
for (const path of assets) {
  const bytes = await readFile(new URL(path, out));
  assert(bytes.length > 100, `${path} must contain an artifact`);
  assert(bytes.length < 25 * 1024 * 1024, `${path} must fit static hosting's per-file allowance`);
  artifactHashes[path] = { sha256: sha(bytes), bytes: bytes.length };
  if (path.endsWith(".png")) {
    assert.equal(bytes.readUInt32BE(16), path === "walkthrough-poster.png" ? 1920 : 1440);
    assert.equal(bytes.readUInt32BE(20), path === "walkthrough-poster.png" ? 1080 : 1000);
  }
  if (path.endsWith(".pdf")) assert(bytes.subarray(0, 8).toString().startsWith("%PDF-1.4"));
}
const video = JSON.parse(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height", "-of", "json", fileURLToPath(new URL("walkthrough.mp4", out))], { encoding: "utf8" }));
assert(Math.abs(Number(video.format.duration) - 28) < 0.1);
assert.equal(video.streams.filter(s => s.codec_type === "video").length, 1);
assert.equal(video.streams.filter(s => s.codec_type === "audio").length, 1);
assert.equal(video.streams.find(s => s.codec_type === "video").width, 1920);
assert.equal(video.streams.find(s => s.codec_type === "video").height, 1080);
const manifest = {
  baseline_commit: "3fd9bb4", study_snapshot_stored_at: study.provenance.taken_at,
  source_files_sha256: sourceHashes, artifacts: artifactHashes,
  claims: {
    "6285 counted launches": "study.json / picture.launchpads[id=pump.fun].launched; counted_hours",
    "158 followed, 150 traded, 1 qualifying volume on or after day 7": "study.json / tokens; picture.launchpads[id=pump.fun].trading_traded.d7",
    "0.7%, Wilson 95% interval 0.1-3.7%": "study.json / picture.launchpads[id=pump.fun].trading_traded.d7",
    "four independent market histories, no network calls": "markets.json / provenance and markets; prepare.mjs",
    "same chart renderer in the report": "web/src/lib/report.js / drawLaunchSpark; scripts/proof/markets.jsx",
  },
  limits: ["Historical four-hour trial; no launchpad-wide inference.", "Creator lookbacks incomplete; no serial-launcher conclusion.", "Other captured launchpads have no followed outcomes in this snapshot.", "Market replay is not a complete case and asserts no shared deployer.", "The hosted interactive case and its separate PDF are fictional."],
};
if (process.argv.includes("--write-manifest")) await writeFile(new URL("manifest.json", out), JSON.stringify(manifest, null, 2) + "\n");
else assert.deepEqual(await readJson(new URL("manifest.json", out)), manifest, "artifact and source hashes must match the reviewed package");
console.log("Verified historical counts, replay provenance, source/artifact hashes, three captures and a 28-second video with an original score.");
