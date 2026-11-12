/**
 * Conversions between stored instants and the screen formats of the contract. All in UTC, as the
 * frontend appends "UTC" when it prints them.
 */

/** ISO 8601, without the `.000` the contract's fixed dates do not carry ("2026-03-14T10:30:00Z"). */
export const isoInstant = (date: Date): string => date.toISOString().replace(/\.000Z$/, "Z");

/** `YYYY-MM-DD HH:MM`, as notes and snapshots show it. */
export const screenDateTime = (date: Date): string => date.toISOString().slice(0, 16).replace("T", " ");

/** `MM-DD HH:MM`, as alerts show it. */
export const shortDateTime = (date: Date): string => date.toISOString().slice(5, 16).replace("T", " ");

/** Reads `YYYY-MM-DD HH:MM` as UTC. */
export function fromScreenDateTime(text: string): Date {
  const date = new Date(`${text.replace(" ", "T")}:00Z`);
  if (Number.isNaN(date.getTime())) throw new Error(`not a YYYY-MM-DD HH:MM date: ${text}`);
  return date;
}

/** Reads `MM-DD HH:MM` as UTC in `year`: the seed alerts carry no year. */
export function fromShortDateTime(text: string, year: number): Date {
  return fromScreenDateTime(`${year}-${text}`);
}
