import type { LaunchFact } from "../domain/facts.js";

const DAY_MS = 86_400_000;

/**
 * Which earlier launches can be told apart (ADR 0037): those with a market history, old enough at
 * the read to have had the whole window, and among them those whose trading faded within `days` of
 * creation (no day of real trading counts as faded). The rule and the deployer's profile count the same way.
 */
export function launchOutcomes(launches: readonly LaunchFact[], days: number): { told: LaunchFact[]; faded: LaunchFact[] } {
  const told = launches.filter(l => l.activity !== null && l.activity !== undefined && Date.parse(l.created_at) + days * DAY_MS <= Date.parse(l.activity.read_at));
  const faded = told.filter(l => {
    const last = l.activity?.last_active_at ?? null;
    return last === null || Date.parse(last) < Date.parse(l.created_at) + days * DAY_MS;
  });
  return { told, faded };
}

/** The launches whose market history was read (ADR 0037). */
export const withHistory = (launches: readonly LaunchFact[]): LaunchFact[] => launches.filter(l => l.activity !== null && l.activity !== undefined);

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
