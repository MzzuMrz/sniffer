/**
 * The only module that knows screen formats: short addresses and signatures, screen dates,
 * amounts with K and M, counts and durations. The engine's texts and the presenters both format
 * through here, so a format changes in one place.
 */

/** `D3a9…7e2c`: four characters, an ellipsis, four characters. */
export const short = (value: string): string => `${value.slice(0, 4)}…${value.slice(-4)}`;

/**
 * Short forms that tell apart every address given: 4…4, or longer where two addresses would look the
 * same (address poisoning: vanity addresses made to match a real wallet's ends). Only the colliding
 * ones grow, one character a side at a time, up to the whole address.
 */
export function distinctShorts(addresses: Iterable<string>): (address: string) => string {
  const unique = [...new Set(addresses)];
  const width = new Map<string, number>(unique.map(a => [a, 4]));
  const form = (address: string, k: number): string => (2 * k >= address.length ? address : `${address.slice(0, k)}…${address.slice(-k)}`);
  for (;;) {
    const byForm = new Map<string, string[]>();
    for (const a of unique) {
      const f = form(a, width.get(a) ?? 4);
      byForm.set(f, [...(byForm.get(f) ?? []), a]);
    }
    const clashes = [...byForm.values()].filter(group => group.length > 1);
    if (clashes.length === 0) break;
    for (const group of clashes) for (const a of group) width.set(a, (width.get(a) ?? 4) + 1);
  }
  return address => form(address, width.get(address) ?? 4);
}

const iso = (instant: string): string => new Date(instant).toISOString();

/** `2026-03-12 17:05` */
export const screenDateTime = (instant: string): string => iso(instant).slice(0, 16).replace("T", " ");
/** `2026-03-12` */
export const screenDate = (instant: string): string => iso(instant).slice(0, 10);
/** `03-12 17:05` */
export const shortDateTime = (instant: string): string => iso(instant).slice(5, 16).replace("T", " ");
/** `03-12` */
export const shortDate = (instant: string): string => iso(instant).slice(5, 10);
/** `17:05` */
export const clock = (instant: string): string => iso(instant).slice(11, 16);
/** `03-11` from a day `2026-03-11`. */
export const shortDay = (day: string): string => day.slice(5, 10);

/** Exact decimal units, without converting the raw integer to floating point. */
function units(value: string | bigint, decimals: number, minimumFraction = 0): string {
  const raw = BigInt(value), magnitude = raw < 0n ? -raw : raw, scale = 10n ** BigInt(decimals);
  const fraction = decimals === 0 ? "" : String(magnitude % scale).padStart(decimals, "0").replace(/0+$/, "").padEnd(minimumFraction, "0");
  return `${raw < 0n ? "-" : ""}${(magnitude / scale).toLocaleString("en-US")}${fraction ? `.${fraction}` : ""}`;
}

/** Every lamport, with at least two decimals: `18.00 SOL`, `0.000000001 SOL`. */
export const sol = (lamports: string | bigint): string => `${units(lamports, 9, 2)} SOL`;

/** A share of supply with one decimal, from raw units: `1.1%`. */
export function share(raw: string | bigint, supply: string | bigint): string {
  if (BigInt(supply) <= 0n) return "unavailable (zero supply)";
  if (BigInt(raw) > 0n && shareValue(raw, supply) < 0.05) return "<0.1%";
  if (BigInt(raw) < BigInt(supply) && shareValue(raw, supply) >= 99.95) return ">99.9%";
  return `${percent(shareValue(raw, supply))}%`;
}

/** Unrounded ratio for calculations; round only when presenting it. */
export function shareValue(raw: string | bigint, supply: string | bigint): number {
  if (BigInt(supply) <= 0n) return Number.NaN;
  // Twelve decimal places avoid binary arithmetic artifacts in otherwise exact percentages.
  const scaled = BigInt(raw) * 100_000_000_000_000n / BigInt(supply);
  return scaled === 0n && BigInt(raw) !== 0n ? Number(raw) / Number(supply) * 100 : Number(scaled) / 1_000_000_000_000;
}

/** One decimal, as data.js writes percentages (18.4, 2.0, 0.8). */
export const percent = (value: number): string => (Math.round(value * 10) / 10).toFixed(1);

/** A share that drops a trailing `.0` where data.js does (`100%`, `60%`). */
export const wholePercent = (value: number): string => `${Math.round(value)}%`;

/** A token amount with thousands separators: `48,000,000`. */
export function tokens(raw: string | bigint, decimals: number): string {
  return units(raw, decimals);
}

/** `$1.84M`, `$412K`, `$96.3K`, `$4.1K`: two decimals under ten million, one under a hundred thousand. */
export function usd(value: string | number): string {
  const amount = Number(value);
  if (amount >= 1_000_000) return `$${trim((amount / 1_000_000).toFixed(amount >= 10_000_000 ? 1 : 2))}M`;
  if (amount >= 1_000) return `$${trim((amount / 1_000).toFixed(amount >= 100_000 ? 0 : 1))}K`;
  return `$${trim(amount.toFixed(2))}`;
}
const trim = (text: string): string => (text.includes(".") ? text.replace(/0+$/, "").replace(/\.$/, "") : text);

/** `2,317` */
export const count = (value: number | string): string => Number(value).toLocaleString("en-US");

/* ---- durations --------------------------------------------------------------------------------- */

const seconds = (from: string, to: string): number => Math.round((Date.parse(to) - Date.parse(from)) / 1000);
export const minutesBetween = (from: string, to: string): number => Math.round(seconds(from, to) / 60);
/** Whole minutes that have passed between two moments (6 min 35 s is six). */
export const minutesElapsed = (from: string, to: string): number => Math.floor(seconds(from, to) / 60);
export const secondsBetween = seconds;

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
/** Small numbers as words, as data.js writes them in prose ("one minute", "four minutes"). */
export const word = (n: number): string => WORDS[n] ?? String(n);
export const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/** `one minute`, `four minutes`, `18 minutes`. */
export const minutesInWords = (n: number): string => `${n <= 10 ? word(n) : String(n)} minute${n === 1 ? "" : "s"}`;

/** `34 minutes`, `5 hours`, `12 days`, `3 years`: a span between two instants, in the largest unit that reads. */
export function spanInWords(from: string, to: string): string {
  const minutes = Math.round(Math.abs(Date.parse(to) - Date.parse(from)) / 60_000);
  if (minutes < 120) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.round(minutes / 60);
  if (hours < 48) return `${hours} hours`;
  const days = Math.round(hours / 24);
  if (days < 730) return `${days} days`;
  return `${Math.round(days / 365)} years`;
}

/** Block times have second precision. Equal timestamps leave the interval unresolved. */
export function sellDuration(from: string, to: string): string {
  const elapsed = Date.parse(to) - Date.parse(from);
  if (!Number.isFinite(elapsed) || elapsed < 0) return "time unknown";
  if (elapsed < 1000) return "within the same recorded second";
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds} s`;
  const [unit, label] = seconds < 3600 ? [60, "min"] : seconds < 86400 ? [3600, "h"] : [86400, "d"];
  const value = Math.floor(seconds * 10 / unit) / 10;
  return `${seconds % unit === 0 ? "" : "about "}${value} ${label}`;
}

/** `MOSS and TALLOW`, `GRAIN, MOSS and TALLOW`. */
export function list(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1) ?? ""}`;
}

/** A share of supply as a plain fraction for prose: 18.4% is "a fifth", 26% "a quarter". */
export function fraction(pct: number): string {
  const options: [number, string][] = [
    [10, "a tenth"],
    [20, "a fifth"],
    [25, "a quarter"],
    [33.3, "a third"],
    [50, "half"],
  ];
  const [, words] = options.reduce((best, option) => (Math.abs(option[0] - pct) < Math.abs(best[0] - pct) ? option : best));
  return words;
}

/** A share with up to two decimals, trailing zeros dropped: `3.45%`, `1.7%`. */
export function sharePrecise(raw: string | bigint, supply: string | bigint): string {
  if (BigInt(supply) <= 0n) return "unavailable (zero supply)";
  if (BigInt(raw) > 0n && shareValue(raw, supply) < 0.005) return "<0.01%";
  if (BigInt(raw) < BigInt(supply) && shareValue(raw, supply) >= 99.995) return ">99.99%";
  const tenThousandths = (BigInt(raw) * 10_000n + BigInt(supply) / 2n) / BigInt(supply);
  return `${trim((Number(tenThousandths) / 100).toFixed(2))}%`;
}

const SOURCE_NAMES: Record<string, string> = {
  "helius-das": "Helius DAS",
  "helius-wallet-identity": "Helius",
  "helius-rpc": "Helius RPC",
  "insightx-labels": "InsightX",
  "market-aggregator": "market aggregator",
  coingecko: "CoinGecko",
  "solana-trades": "Solana",
  "market-history": "market history source",
  "x-api": "X API",
  "x-account": "X API",
  "archive-today": "archive-today",
  wayback: "Wayback Machine",
  rugcheck: "RugCheck",
  "solana-rpc": "Solana RPC",
  "service-labels": "service labels",
};

/** How prose names a source id: "Helius DAS", "market aggregator". */
export const sourceName = (id: string): string => SOURCE_NAMES[id] ?? id;
