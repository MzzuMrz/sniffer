import type { LaunchFact } from "../domain/facts.js";
import { list, sourceName } from "../format/index.js";

const DAY_MS = 86_400_000;

/**
 * Which earlier launches can be told apart (ADR 0037): those with a market history, old enough at
 * the read to have had the whole window, and among them those whose trading faded within `days` of
 * creation (no day of real trading counts as faded). The rule and the deployer's profile count the same way.
 */
export function launchOutcomes(launches: readonly LaunchFact[], days: number): { told: LaunchFact[]; faded: LaunchFact[] } {
  const told = launches.filter(l => l.activity !== null && l.activity !== undefined && tradingAfter(l.created_at, l.activity.last_active_at, l.activity.read_at, days) !== null);
  const faded = told.filter(l => tradingAfter(l.created_at, l.activity?.last_active_at ?? null, l.activity?.read_at ?? l.read_at, days) === false);
  return { told, faded };
}

/**
 * Whether a market was still trading in earnest `days` after its creation (ADR 0037, 0038): its last
 * active day starts at least `days` × 24 h after the creation. Null when it was younger than that at the
 * read, so it cannot be told either way. No active day at all is `false`. The deployer's profile, the
 * finding and the survival study all count with this one rule.
 */
export function tradingAfter(createdAt: string, lastActiveAt: string | null, readAt: string, days: number): boolean | null {
  const due = Date.parse(createdAt) + days * DAY_MS;
  if (due > Date.parse(readAt)) return null;
  return lastActiveAt !== null && Date.parse(lastActiveAt) >= due;
}

/** The launches whose market history was read (ADR 0037). */
export const withHistory = (launches: readonly LaunchFact[]): LaunchFact[] => launches.filter(l => l.activity !== null && l.activity !== undefined);

/** Who gave these launches' market histories, named as prose names them (ADR 0045): a stored case keeps its own provider. */
export const historyProviders = (launches: readonly LaunchFact[]): string =>
  list([...new Set(launches.flatMap(l => (l.activity === null || l.activity === undefined ? [] : [sourceName(l.activity.source)])))]);

/** The launch with the highest peak market cap read, if any has one. */
export function bestPeak(launches: readonly LaunchFact[]): (LaunchFact & { peak_market_cap_usd: NonNullable<LaunchFact["peak_market_cap_usd"]> }) | undefined {
  let best: (LaunchFact & { peak_market_cap_usd: NonNullable<LaunchFact["peak_market_cap_usd"]> }) | undefined;
  for (const l of launches) {
    const peak = l.peak_market_cap_usd;
    if (peak !== null && (best === undefined || Number(peak.value) > Number(best.peak_market_cap_usd.value))) best = { ...l, peak_market_cap_usd: peak };
  }
  return best;
}

/** Whole days from a launch's creation day to its last active day; "still trading" when that day is the read's or the one before. */
export function activeDays(launch: LaunchFact): { kind: "none" } | { kind: "still" } | { kind: "until"; day: string; after: number } | undefined {
  const activity = launch.activity;
  if (activity === null || activity === undefined) return undefined;
  const last = activity.last_active_at;
  if (last === null) return { kind: "none" };
  if (Date.parse(last) >= Date.parse(activity.read_at.slice(0, 10)) - DAY_MS) return { kind: "still" };
  return { kind: "until", day: last.slice(0, 10), after: Math.max(0, Math.round((Date.parse(last) - Date.parse(launch.created_at.slice(0, 10))) / DAY_MS)) };
}
