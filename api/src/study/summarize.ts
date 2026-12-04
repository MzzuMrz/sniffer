import { DEPLOYER_BUCKETS, STUDY_LOOKBACK_DAYS, STUDY_MIN_TOLD, STUDY_WINDOW_DAYS, type LaunchSurvival, type LaunchpadStudy, type Rate } from "../contract/study.js";
import { tradingAfter } from "../engine/launch-outcomes.js";

/*
 * The survival study's picture (ADR 0038), from the followed launches as stored: pure, so the same rows
 * always give the same picture.
 */

export const METHOD_VERSION = "1";
const DAY_MS = 86_400_000;

export type StudyRow = {
  mint: string;
  launchpad: string;
  cohort: "chain" | "listed";
  createdAt: Date;
  state: "history" | "unlisted";
  readAt: Date;
  peakUsd: string | null;
  lastActiveAt: Date | null;
  activeDays: number;
  trading: { d1: boolean | null; d7: boolean | null; d30: boolean | null };
  graduated: boolean | null;
  /** Tokens the same wallet launched in the 7 days before (pump.fun), null when not counted. */
  earlier7d: number | null;
};

export type StudyInput = {
  rows: readonly StudyRow[];
  /** Launches counted on chain per launchpad, per hour. */
  hours: readonly { launchpad: string; hour: Date; launched: number }[];
  samplePermille: Readonly<Record<string, number>>;
  activeVolumePct: number;
  takenAt: Date;
};

const LABELS: Record<string, string> = {
  "pump.fun": "pump.fun",
  "letsbonk-fun": "letsbonk.fun",
  "raydium-launchlab": "Raydium LaunchLab",
  "meteora-dbc": "Meteora DBC",
  "bags-fm": "Bags",
  moonshot: "Moonshot",
};
export const labelOf = (launchpad: string): string => LABELS[launchpad] ?? launchpad;

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");
const round1 = (n: number): number => Math.round(n * 10) / 10;

/** A share with its 95% Wilson interval; null figures below STUDY_MIN_TOLD. */
export function rate(count: number, told: number): Rate {
  if (told < STUDY_MIN_TOLD) return { told, count, pct: null, low: null, high: null };
  const z = 1.96;
  const p = count / told;
  const denominator = 1 + (z * z) / told;
  const centre = (p + (z * z) / (2 * told)) / denominator;
  const half = (z * Math.sqrt((p * (1 - p)) / told + (z * z) / (4 * told * told))) / denominator;
  return { told, count, pct: round1(p * 100), low: round1(Math.max(0, centre - half) * 100), high: round1(Math.min(1, centre + half) * 100) };
}

const told = (rows: readonly StudyRow[], day: "d1" | "d7" | "d30"): Rate => {
  const known = rows.filter(r => r.trading[day] !== null);
  return rate(known.filter(r => r.trading[day] === true).length, known.length);
};
const byDay = (rows: readonly StudyRow[]) => ({ d1: told(rows, "d1"), d7: told(rows, "d7"), d30: told(rows, "d30") });

/** The value at a quantile of sorted numbers (nearest rank). */
function quantile(sorted: readonly number[], q: number): number | undefined {
  if (sorted.length === 0) return undefined;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(q * sorted.length) - 1))];
}
const usdText = (n: number | undefined): string | null => (n === undefined ? null : String(Math.round(n)));

/** Day n of the curve: among tokens that traded and were at least n days old at their read, how many still traded. */
function curveOf(traded: readonly StudyRow[]): LaunchpadStudy["curve"] {
  const out: LaunchpadStudy["curve"] = [];
  for (let day = 0; day <= STUDY_WINDOW_DAYS; day++) {
    let toldN = 0;
    let still = 0;
    for (const r of traded) {
      const at = tradingAfter(iso(r.createdAt), r.lastActiveAt === null ? null : iso(r.lastActiveAt), iso(r.readAt), day);
      if (at === null) continue;
      toldN++;
      if (at) still++;
    }
    out.push({ day, told: toldN, count: still });
  }
  return out;
}

function launchpadOf(id: string, rows: readonly StudyRow[], input: StudyInput): LaunchpadStudy {
  const cohort = rows[0]?.cohort ?? "listed";
  const listed = rows.filter(r => r.state === "history");
  const traded = listed.filter(r => r.activeDays > 0);
  const created = rows.map(r => r.createdAt.getTime()).sort((a, b) => a - b);
  const reads = rows.map(r => r.readAt.getTime()).sort((a, b) => a - b);
  const from = created[0];
  const to = created.at(-1);
  /* Launched on chain within the hours the followed tokens come from. */
  const launched =
    cohort === "chain" && from !== undefined && to !== undefined
      ? input.hours.filter(h => h.launchpad === id && h.hour.getTime() + 3_600_000 > from && h.hour.getTime() <= to).reduce((sum, h) => sum + h.launched, 0)
      : null;
  const peaks = listed.map(r => (r.peakUsd === null ? Number.NaN : Number(r.peakUsd))).filter(n => Number.isFinite(n)).sort((a, b) => a - b);
  const graduatedKnown = listed.filter(r => r.graduated !== null);
  return {
    id,
    label: labelOf(id),
    cohort,
    launched,
    followed: rows.length,
    listed: listed.length,
    traded: traded.length,
    graduated: rate(graduatedKnown.filter(r => r.graduated === true).length, graduatedKnown.length),
    trading: byDay(rows),
    trading_traded: byDay(traded),
    curve: curveOf(traded),
    peak: { median_usd: usdText(quantile(peaks, 0.5)), p90_usd: usdText(quantile(peaks, 0.9)), over_100k: rate(peaks.filter(p => p >= 100_000).length, peaks.length) },
    sample_permille: input.samplePermille[id] ?? 1000,
    cohort_from: from === undefined ? null : iso(new Date(from)),
    cohort_to: to === undefined ? null : iso(new Date(to)),
    read_from: reads[0] === undefined ? null : iso(new Date(reads[0])),
    read_to: reads.at(-1) === undefined ? null : iso(new Date(reads.at(-1) as number)),
    source: "coingecko",
    launched_source: cohort === "chain" ? "helius-history" : null,
  };
}

const bucketOf = (earlier: number): (typeof DEPLOYER_BUCKETS)[number] => (earlier === 0 ? "0" : earlier < 10 ? "1-9" : "10+");

/** Monday of the UTC week a date falls in, as YYYY-MM-DD. */
export function weekOf(date: Date): string {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const shift = (day.getUTCDay() + 6) % 7;
  return new Date(day.getTime() - shift * DAY_MS).toISOString().slice(0, 10);
}

export function summarize(input: StudyInput): LaunchSurvival {
  const pads = new Map<string, StudyRow[]>();
  for (const r of input.rows) pads.set(r.launchpad, [...(pads.get(r.launchpad) ?? []), r]);
  /* pump.fun first, then the others by how many were followed. */
  const order = [...pads.keys()].sort((a, b) => (a === "pump.fun" ? -1 : b === "pump.fun" ? 1 : (pads.get(b)?.length ?? 0) - (pads.get(a)?.length ?? 0)));
  const launchpads = order.map(id => launchpadOf(id, pads.get(id) ?? [], input));

  const counted = input.rows.filter(r => r.launchpad === "pump.fun" && r.earlier7d !== null);
  const deployers = DEPLOYER_BUCKETS.map(bucket => {
    const rows = counted.filter(r => bucketOf(r.earlier7d ?? 0) === bucket);
    return { bucket, followed: rows.length, trading: byDay(rows) };
  });

  const weeks = new Map<string, StudyRow[]>();
  for (const r of input.rows) {
    if (r.state !== "history" || r.activeDays === 0) continue;
    const key = `${weekOf(r.createdAt)}|${r.launchpad}`;
    weeks.set(key, [...(weeks.get(key) ?? []), r]);
  }
  return {
    taken_at: iso(input.takenAt),
    method: { version: METHOD_VERSION, active_volume_pct: input.activeVolumePct, days: [1, 7, 30], lookback_days: STUDY_LOOKBACK_DAYS, min_told: STUDY_MIN_TOLD },
    launchpads,
    deployers,
    weeks: [...weeks.entries()]
      .map(([key, rows]) => {
        const [week = "", launchpad = ""] = key.split("|");
        return { week, launchpad, followed: rows.length, d7: told(rows, "d7") };
      })
      .sort((a, b) => a.week.localeCompare(b.week) || a.launchpad.localeCompare(b.launchpad)),
    attribution: { text: "Powered by CoinGecko", url: "https://www.coingecko.com/en/api" },
  };
}
