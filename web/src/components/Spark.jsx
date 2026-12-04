/* A launch's first 30 days in one line (C35): a column per day with trades, as tall as that day's highest
   price against the peak; a day without trades leaves the baseline bare. The peak's column is lit, the rest
   gray. Ticks under the baseline mark days 1, 7 and 30, the study's milestones. Hovering a day says its
   number; the whole spark has a name a screen reader says. Shared by Deployer research and the study. */
import { sparkColumns, sparkLabel, WINDOW_DAYS } from "../lib/survival.js";

const PITCH = 5;
const HEIGHT = 26;
const MILESTONES = [1, 7, 30];

export function Spark({ chart, height = HEIGHT }) {
  if (!chart || !Array.isArray(chart.points)) return null;
  const columns = sparkColumns(chart.points, { height, pitch: PITCH });
  const peak = columns.reduce((best, c) => (best === null || c.permille > best.permille ? c : best), null);
  const width = (WINDOW_DAYS + 1) * PITCH;
  const byDay = new Map(columns.map(c => [c.day, c]));
  return (
    <svg className="spark" viewBox={`0 0 ${width} ${height + 5}`} width={width} height={height + 5} role="img" aria-label={sparkLabel(chart)}>
      <line className="spark-base" x1="0" x2={width} y1={height + 0.5} y2={height + 0.5} />
      {MILESTONES.map(d => <line key={d} className="spark-tick" x1={d * PITCH + 1.5} x2={d * PITCH + 1.5} y1={height + 1} y2={height + 5} />)}
      {columns.map(c => <rect key={c.day} className={c === peak ? "spark-col peak" : "spark-col"} x={c.x} y={c.y} width={c.w} height={c.h} />)}
      {/* Hit areas wider than the columns: the whole day's slot, so a 3px column is easy to hover. */}
      {Array.from({ length: WINDOW_DAYS + 1 }, (_, day) => {
        const c = byDay.get(day);
        return (
          <rect key={`hit-${day}`} className="spark-hit" x={day * PITCH} y="0" width={PITCH} height={height + 5}>
            <title>{c ? `day ${day} · high ${Math.round(c.permille / 10)}% of the peak` : `day ${day} · no trades`}</title>
          </rect>
        );
      })}
    </svg>
  );
}
