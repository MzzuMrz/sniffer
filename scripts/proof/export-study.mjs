/* One-time, read-only export of the dated trial. No runtime, migrations, jobs or provider clients. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { StudyStore } from "../../api/dist/study/store.js";
import { launchSurvivalSchema, studyTokenSchema } from "../../api/dist/contract/study.js";

const requireApi = createRequire(new URL("../../api/package.json", import.meta.url));
const { Pool } = requireApi("pg");
const { drizzle } = requireApi("drizzle-orm/node-postgres");
const target = new URL("../../web/public/proof/study.json", import.meta.url);
const takenAt = "2026-12-03T16:27:02.406Z";
const iso = date => date.toISOString().replace(/\.\d{3}Z$/, "Z");
if (!process.env.PROOF_STUDY_DATABASE_URL) throw new Error("Set PROOF_STUDY_DATABASE_URL to the local trial database. It is only read.");
const pool = new Pool({ connectionString: process.env.PROOF_STUDY_DATABASE_URL, options: "-c default_transaction_read_only=on", max: 1 });
try {
  const found = await pool.query("select payload from study_snapshots where taken_at = $1", [takenAt]);
  assert.equal(found.rows.length, 1, "the selected immutable snapshot exists exactly once");
  const picture = launchSurvivalSchema.parse(found.rows[0].payload);
  assert.equal(picture.taken_at, iso(new Date(takenAt)));
  const store = new StudyStore(drizzle(pool));
  const tokens = [];
  let cursor;
  for (;;) {
    const rows = await store.tokens({ limit: 50, from: new Date("2026-11-01T00:00:00Z"), ...(cursor ? { cursor } : {}) });
    for (const row of rows.slice(0, 50)) {
      tokens.push(studyTokenSchema.parse({
        mint: row.mint, name: row.name, symbol: row.symbol, launchpad: row.launchpad,
        created_at: iso(row.createdAt), creator: row.creator,
        earlier_launches_7d: row.earlier === null ? null : Number(row.earlier), state: row.state,
        peak_usd: row.peakUsd, peak_at: row.peakAt ? iso(row.peakAt) : null,
        last_active_at: row.lastActiveAt ? iso(row.lastActiveAt) : null,
        trading: { d1: row.d1, d7: row.d7, d30: row.d30 }, graduated: row.graduated,
        path: row.path ?? [], pool_url: row.pool ? `https://www.geckoterminal.com/solana/pools/${row.pool}` : null,
        case_id: row.caseId, source: "coingecko", read_at: iso(row.readAt),
      }));
    }
    if (rows.length <= 50) break;
    const last = rows[49];
    cursor = { at: last.createdAt, mint: last.mint };
  }
  assert(tokens.every(t => Date.parse(t.read_at) <= Date.parse(takenAt)), "no token outcome may be newer than the picture");
  const pump = picture.launchpads.find(p => p.id === "pump.fun");
  assert.equal(tokens.length, pump.followed);
  assert.equal(tokens.filter(t => t.trading.d7 === true).length, pump.trading.d7.count);
  const hours = await pool.query("select launchpad, hour, launched, source, read_at from study_hours order by launchpad, hour");
  const captured = await pool.query("select launchpad, count(*)::int as launches from study_launches group by launchpad order by launchpad");
  await mkdir(new URL(".", target), { recursive: true });
  await writeFile(target, JSON.stringify({
    provenance: {
      kind: "historical-run", source: "study_trial", taken_at: takenAt,
      limitation: "Four counted pump.fun hours, not a representative launchpad study. Other launchpads were captured but have no followed outcomes here. Creator lookbacks do not cover a complete preceding week.",
      exported_tables: ["study_snapshots", "study_hours", "study_launches (counts)", "study_outcomes (derived public fields)"],
      raw_candles_included: false,
    },
    picture, tokens, counted_hours: hours.rows, captured: captured.rows,
  }, null, 2) + "\n");
  console.log(`Exported the ${takenAt} picture and ${tokens.length} underlying tokens; database was read-only.`);
} finally { await pool.end(); }
