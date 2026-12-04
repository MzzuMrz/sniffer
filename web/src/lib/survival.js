/* The geometry and the words of the survival figures (ADR 0038, C34, C35): pure, so the screen, the PDF and
   the tests draw the same thing. A chart never shows a share below the study's minimum of tokens told. */

/** Below this many tokens told, a share is "too few to say" (the API sends null; the curve stops drawing). */
export const MIN_TOLD = 30;
export const WINDOW_DAYS = 30;

/**
 * One column per day of the first 30, as tall as that day's highest price against the peak. A day with no
 * candle draws nothing: no trade that day. `pitch` is the room per day; the column takes it minus the gap.
 * @param {[number, number][]} points [day, permille of the peak]
 */
export function sparkColumns(points, { height, pitch = 5, gap = 2, floor = 1 } = {}) {
  const width = Math.max(1, pitch - gap);
  return (points || [])
    .filter(([day]) => day >= 0 && day <= WINDOW_DAYS)
    .map(([day, permille]) => {
      const h = Math.max(floor, Math.round((Math.min(1000, Math.max(0, permille)) / 1000) * height));
      return { day, permille, x: day * pitch, y: height - h, w: width, h };
    });
}

/** What a reader of the spark hears: the days with trades, the peak's day and the last active day. */
export function sparkLabel(chart) {
  if (!chart) return "";
  const traded = chart.points.length;
  const parts = [`First ${chart.window_days} days: trades on ${traded} ${traded === 1 ? "day" : "days"}`];
  if (chart.peak_day !== null && chart.peak_day !== undefined) parts.push(`peak on day ${chart.peak_day}`);
  if (chart.last_active_day !== null && chart.last_active_day !== undefined) parts.push(`last active on day ${chart.last_active_day}`);
  else parts.push("no day of real trading");
  return parts.join(", ");
}

/** A share as text: "12.4%", or null when there are too few to say. */
export const pctText = rate => (rate && rate.pct !== null && rate.pct !== undefined ? `${rate.pct}%` : null);

/** The 95% interval as text: "9.1–16.4%". */
export const intervalText = rate => (rate && rate.low !== null && rate.high !== null && rate.low !== undefined ? `${rate.low}–${rate.high}%` : null);

/** "12.4% (9.1–16.4%)" or "too few (12)". */
export function rateText(rate) {
  const pct = pctText(rate);
  if (pct === null) return `too few (${rate ? rate.told : 0})`;
  return `${pct} (${intervalText(rate)})`;
}

/** "of 1,204" — how many the share is told over. */
export const toldText = rate => `of ${(rate ? rate.told : 0).toLocaleString("en-US")}`;

/** Whole dollars as "$2.9K", "$41K", "$1.2M". */
export function usdShort(text) {
  if (text === null || text === undefined) return "—";
  const n = Number(text);
  if (!Number.isFinite(n)) return "—";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}K`;
  return `$${Math.round(n)}`;
}

/**
 * The survival curve as steps: a point per day where at least MIN_TOLD tokens were old enough, as a share
 * of those. A day below the minimum breaks the line (no share is drawn where too few were told).
 * @returns {{ day: number, share: number, told: number, count: number }[][]} runs of consecutive days
 */
export function curveRuns(curve) {
  const runs = [];
  let run = [];
  for (const point of curve || []) {
    if (point.told >= MIN_TOLD) run.push({ day: point.day, share: point.count / point.told, told: point.told, count: point.count });
    else if (run.length) { runs.push(run); run = []; }
  }
  if (run.length) runs.push(run);
  return runs;
}

/** An SVG path of steps through runs of {day, share}: horizontal for a day, then down (or up) to the next. */
export function stepPath(runs, { width, height, days = WINDOW_DAYS }) {
  const x = day => (day / days) * width;
  const y = share => height - share * height;
  return runs
    .map(run => run.map((p, i) => {
      const next = run[i + 1];
      const start = `${i === 0 ? "M" : "L"}${x(p.day).toFixed(1)} ${y(p.share).toFixed(1)}`;
      const end = next ? `L${x(next.day).toFixed(1)} ${y(p.share).toFixed(1)}` : `L${x(Math.min(days, p.day + 1)).toFixed(1)} ${y(p.share).toFixed(1)}`;
      return `${start} ${end}`;
    }).join(" "))
    .join(" ");
}

/** The UTC day of an instant, as YYYY-MM-DD. */
export const dayOf = iso => (typeof iso === "string" ? iso.slice(0, 10) : "");

/** The permalink of a picture: this page with ?at= its day, keeping the anchor. */
export function permalink(takenAt, href = typeof location === "object" ? location.href : "") {
  const url = new URL(href || "http://localhost/launchpads");
  url.searchParams.set("at", dayOf(takenAt));
  return url.toString();
}
