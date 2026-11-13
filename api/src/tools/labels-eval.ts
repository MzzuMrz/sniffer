import { readdirSync, readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import pg from "pg";
import { z } from "zod";
import { evidenceLevelSchema } from "../contract/primitives.js";
import { short } from "../format/index.js";

/*
 * `node dist/tools/labels-eval.js (--db <url> | --api <url>) [--labels <dir>] [--reviewed-only] [--case <id>]...`
 * (pnpm labels:eval). Measures the holder map against the hand labels in docs/backend/labels: for
 * each labeled pair, whether the stored prediction (the `holders` payload) links its two wallets.
 * Precision and recall count labeled pairs only, in two variants: any predicted link, and only
 * links that are not `weak` (the ones that can join a group). Links are matched by short address
 * (`XXXX…YYYY`, the payload's node keys), in either direction. Read-only: it never builds a case.
 */

/* ---- label files --------------------------------------------------------------------------- */

const linkTypeSchema = z.enum(["funding", "token_transfer", "mixed", "shared_service", "timing"]);
export type LinkType = z.infer<typeof linkTypeSchema>;
type Level = z.infer<typeof evidenceLevelSchema>;

const pairSchema = z
  .object({
    id: z.string().min(1),
    a: z.string().min(32),
    b: z.string().min(32),
    a_short: z.string().min(1),
    b_short: z.string().min(1),
    expect: z.enum(["link", "no_link"]),
    type: linkTypeSchema.optional(),
    min_level: evidenceLevelSchema.optional(),
    category: z.string().min(1),
    why: z.string().min(1),
    evidence: z.array(z.record(z.string(), z.unknown())).min(1),
  })
  .loose()
  .superRefine((pair, ctx) => {
    if (pair.a_short !== short(pair.a)) ctx.addIssue({ code: "custom", message: `a_short is not the short form of a (${short(pair.a)})` });
    if (pair.b_short !== short(pair.b)) ctx.addIssue({ code: "custom", message: `b_short is not the short form of b (${short(pair.b)})` });
    if (pair.a_short === pair.b_short) ctx.addIssue({ code: "custom", message: "a and b have the same short form: the pair cannot be matched" });
    if (pair.expect === "link" && (pair.type === undefined || pair.min_level === undefined)) {
      ctx.addIssue({ code: "custom", message: "a link pair needs type and min_level" });
    }
  });
export type LabelPair = z.infer<typeof pairSchema>;

export const labelFileSchema = z
  .object({
    case_id: z.string().min(1),
    mint: z.string().min(32),
    symbol: z.string().min(1),
    status: z.enum(["proposed", "reviewed"]),
    criteria_version: z.string().min(1),
    pairs: z.array(pairSchema),
  })
  .loose()
  .superRefine((file, ctx) => {
    const seen = new Set<string>();
    for (const pair of file.pairs) {
      const key = pairKey(pair.a_short, pair.b_short);
      if (seen.has(key)) ctx.addIssue({ code: "custom", message: `pair ${pair.id}: the same two wallets are labeled twice` });
      seen.add(key);
    }
  });
export type LabelFile = z.infer<typeof labelFileSchema>;

/* ---- predictions --------------------------------------------------------------------------- */

const predictedLinkSchema = z.object({ from: z.string().min(1), to: z.string().min(1), level: evidenceLevelSchema, type: z.string() }).loose();
export type PredictedLink = z.infer<typeof predictedLinkSchema>;
/** The part of the `holders` payload the evaluation reads: node keys and links. */
export const holdersPayloadSchema = z.object({ nodes: z.record(z.string(), z.unknown()), links: z.array(predictedLinkSchema) }).loose();
export type Prediction = { nodes: Set<string>; links: PredictedLink[] };

export const toPrediction = (payload: unknown): Prediction => {
  const parsed = holdersPayloadSchema.parse(payload);
  return { nodes: new Set(Object.keys(parsed.nodes)), links: parsed.links };
};

/* ---- metrics ------------------------------------------------------------------------------- */

/** The same key for (a, b) and (b, a). */
export const pairKey = (a: string, b: string): string => (a < b ? `${a}|${b}` : `${b}|${a}`);

const LEVEL_RANK: Record<Level, number> = { weak: 0, hypothesis: 1, indication: 2, fact: 3 };

/** The display type of a link (presenters/holders.ts) as the domain types it can stand for. */
export function displayTypes(display: string): LinkType[] {
  if (display === "Funding" || display === "Shared funding source") return ["funding"];
  if (display.startsWith("Token transfer")) return ["token_transfer"];
  if (display === "Funding + token transfer") return ["mixed"];
  if (display === "Timing only") return ["timing", "shared_service"];
  return [];
}

export type Variant = "any" | "non_weak";
export const VARIANTS: readonly Variant[] = ["any", "non_weak"];
export type Counts = { tp: number; fp: number; fn: number; tn: number };
export type Miss = { id: string; a_short: string; b_short: string; why: string; predicted: string[]; in_map: { a: boolean; b: boolean } };
export type Mismatch = { id: string; a_short: string; b_short: string; expected: string; predicted: string };
export type CaseResult = {
  case_id: string;
  symbol: string;
  status: LabelFile["status"];
  pairs: number;
  counts: Record<Variant, Counts>;
  fp: Record<Variant, Miss[]>;
  fn: Record<Variant, Miss[]>;
  /** True positives (non-weak variant) whose best level is below `min_level`, or whose type differs. */
  mismatches: Mismatch[];
};

const emptyCounts = (): Counts => ({ tp: 0, fp: 0, fn: 0, tn: 0 });

export function evaluateCase(file: LabelFile, prediction: Prediction): CaseResult {
  const byPair = new Map<string, PredictedLink[]>();
  for (const link of prediction.links) {
    const key = pairKey(link.from, link.to);
    byPair.set(key, [...(byPair.get(key) ?? []), link]);
  }
  const result: CaseResult = {
    case_id: file.case_id,
    symbol: file.symbol,
    status: file.status,
    pairs: file.pairs.length,
    counts: { any: emptyCounts(), non_weak: emptyCounts() },
    fp: { any: [], non_weak: [] },
    fn: { any: [], non_weak: [] },
    mismatches: [],
  };
  /*
   * The node key of a labeled wallet: its 4…4 form, or a longer `head…tail` form when the map had to
   * tell it apart from a wallet with the same ends (address poisoning, hardening-3). The longest
   * key that fits the full address wins.
   */
  const keyOf = (address: string, fallback: string): string =>
    [...prediction.nodes]
      .filter(key => {
        const [head = "", tail = ""] = key.split("…");
        return head !== "" && tail !== "" && address.startsWith(head) && address.endsWith(tail);
      })
      .sort((x, y) => y.length - x.length)[0] ?? fallback;
  for (const pair of file.pairs) {
    const aKey = keyOf(pair.a, pair.a_short);
    const bKey = keyOf(pair.b, pair.b_short);
    const links = byPair.get(pairKey(aKey, bKey)) ?? [];
    const miss: Miss = {
      id: pair.id,
      a_short: pair.a_short,
      b_short: pair.b_short,
      why: pair.why,
      predicted: links.map(l => `${l.level} · ${l.type}`),
      in_map: { a: prediction.nodes.has(aKey), b: prediction.nodes.has(bKey) },
    };
    for (const variant of VARIANTS) {
      const counted = variant === "any" ? links : links.filter(l => l.level !== "weak");
      const predicted = counted.length > 0;
      const counts = result.counts[variant];
      if (pair.expect === "link" && predicted) counts.tp += 1;
      else if (pair.expect === "link") {
        counts.fn += 1;
        result.fn[variant].push(miss);
      } else if (predicted) {
        counts.fp += 1;
        result.fp[variant].push(miss);
      } else counts.tn += 1;
    }
    const strong = links.filter(l => l.level !== "weak");
    const best = strong.reduce<PredictedLink | undefined>((top, l) => (top === undefined || LEVEL_RANK[l.level] > LEVEL_RANK[top.level] ? l : top), undefined);
    if (pair.expect === "link" && best !== undefined && pair.min_level !== undefined && pair.type !== undefined) {
      const lowLevel = LEVEL_RANK[best.level] < LEVEL_RANK[pair.min_level];
      const type = pair.type;
      const otherType = !strong.some(l => displayTypes(l.type).includes(type));
      if (lowLevel || otherType) {
        result.mismatches.push({ id: pair.id, a_short: pair.a_short, b_short: pair.b_short, expected: `${pair.min_level}+ · ${pair.type}`, predicted: `${best.level} · ${best.type}` });
      }
    }
  }
  return result;
}

export const precision = (c: Counts): number | null => (c.tp + c.fp === 0 ? null : c.tp / (c.tp + c.fp));
export const recall = (c: Counts): number | null => (c.tp + c.fn === 0 ? null : c.tp / (c.tp + c.fn));

export function total(results: CaseResult[]): Record<Variant, Counts> {
  const sum = { any: emptyCounts(), non_weak: emptyCounts() };
  for (const r of results) {
    for (const variant of VARIANTS) {
      const into = sum[variant];
      const from = r.counts[variant];
      into.tp += from.tp;
      into.fp += from.fp;
      into.fn += from.fn;
      into.tn += from.tn;
    }
  }
  return sum;
}

/** Only the files a reviewer marked `reviewed`, when asked; the rest are reported as skipped. */
export function selectLabels(files: LabelFile[], reviewedOnly: boolean): { used: LabelFile[]; skipped: LabelFile[] } {
  return reviewedOnly ? { used: files.filter(f => f.status === "reviewed"), skipped: files.filter(f => f.status !== "reviewed") } : { used: files, skipped: [] };
}

/* ---- report -------------------------------------------------------------------------------- */

const pct = (value: number | null): string => (value === null ? "n/a" : `${(value * 100).toFixed(1)}%`);
const line = (label: string, c: Counts): string =>
  `${label.padEnd(10)} precision ${pct(precision(c)).padStart(6)}  recall ${pct(recall(c)).padStart(6)}  (TP ${c.tp}, FP ${c.fp}, FN ${c.fn}, TN ${c.tn})`;
const missLine = (m: Miss): string => {
  const outside = [!m.in_map.a ? m.a_short : null, !m.in_map.b ? m.b_short : null].filter(x => x !== null);
  const predicted = m.predicted.length === 0 ? "" : ` [predicted: ${m.predicted.join("; ")}]`;
  const map = outside.length === 0 ? "" : ` [not in the map: ${outside.join(", ")}]`;
  return `    ${m.id} ${m.a_short} ~ ${m.b_short}: ${m.why}${predicted}${map}`;
};

export function formatReport(results: CaseResult[], files: { used: LabelFile[]; skipped: LabelFile[] }, source: string): string {
  const out: string[] = [];
  const all = [...files.used, ...files.skipped];
  const count = (status: LabelFile["status"]) => all.filter(f => f.status === status);
  const pairs = (list: LabelFile[]) => list.reduce((n, f) => n + f.pairs.length, 0);
  out.push(`Labels: ${all.length} files, ${count("reviewed").length} reviewed (${pairs(count("reviewed"))} pairs), ${count("proposed").length} proposed (${pairs(count("proposed"))} pairs).`);
  if (files.skipped.length > 0) out.push(`Skipped (not reviewed): ${files.skipped.map(f => f.case_id).join(", ")}.`);
  out.push(`Predictions: ${source}.`, "");
  for (const r of results) {
    const positives = r.counts.any.tp + r.counts.any.fn;
    out.push(`${r.case_id} $${r.symbol} (${r.status}, ${r.pairs} pairs: ${positives} link, ${r.pairs - positives} no_link)`);
    out.push(`  ${line("any", r.counts.any)}`, `  ${line("non-weak", r.counts.non_weak)}`);
    for (const variant of VARIANTS) {
      const name = variant === "any" ? "any" : "non-weak";
      if (r.fp[variant].length > 0) out.push(`  FP (${name}):`, ...r.fp[variant].map(missLine));
      if (r.fn[variant].length > 0) out.push(`  FN (${name}):`, ...r.fn[variant].map(missLine));
    }
    if (r.mismatches.length > 0) {
      out.push("  Linked, but below the expected level or with another type:");
      for (const m of r.mismatches) out.push(`    ${m.id} ${m.a_short} ~ ${m.b_short}: expected ${m.expected}, predicted ${m.predicted}`);
    }
    out.push("");
  }
  const sum = total(results);
  out.push(`Overall (${results.length} cases, ${results.reduce((n, r) => n + r.pairs, 0)} pairs)`, `  ${line("any", sum.any)}`, `  ${line("non-weak", sum.non_weak)}`);
  return out.join("\n");
}

/* ---- I/O ----------------------------------------------------------------------------------- */

export const DEFAULT_LABELS = new URL("../../../docs/backend/labels/", import.meta.url);

export function readLabels(dir: URL): LabelFile[] {
  return readdirSync(dir)
    .filter(name => name.endsWith(".json"))
    .sort()
    .map(name => {
      const parsed = labelFileSchema.safeParse(JSON.parse(readFileSync(new URL(name, dir), "utf8")));
      if (!parsed.success) throw new Error(`${name}: ${z.prettifyError(parsed.error)}`);
      return parsed.data;
    });
}

/** The `holders` payload of each case's latest build. */
export async function predictionsFromDb(url: string, caseIds: string[]): Promise<Map<string, Prediction>> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    const found = new Map<string, Prediction>();
    for (const id of caseIds) {
      const answer = await client.query<{ payload: unknown }>(
        `SELECT mr.payload FROM module_results mr JOIN builds b ON b.id = mr.build_id
         WHERE b.case_id = $1 AND mr.module = 'holders' ORDER BY b.created_at DESC, b.seq DESC LIMIT 1`,
        [id],
      );
      const row = answer.rows[0];
      if (row !== undefined) found.set(id, toPrediction(row.payload));
    }
    return found;
  } finally {
    await client.end();
  }
}

const envelopeSchema = z.object({ ok: z.boolean(), data: z.unknown().optional() }).loose();

/** GET /cases/{id}/modules/holders from a running API (the stored result; it does not rebuild). */
export async function predictionsFromApi(base: string, caseIds: string[], cookie?: string): Promise<Map<string, Prediction>> {
  const found = new Map<string, Prediction>();
  for (const id of caseIds) {
    const response = await fetch(`${base.replace(/\/$/, "")}/cases/${encodeURIComponent(id)}/modules/holders`, cookie === undefined ? {} : { headers: { cookie } });
    const body = envelopeSchema.parse(await response.json());
    if (response.ok && body.ok) found.set(id, toPrediction(body.data));
  }
  return found;
}

type Options = { db?: string; api?: string; cookie?: string; labels: URL; reviewedOnly: boolean; cases: string[] };

export function parseArgs(argv: string[]): Options {
  const options: Options = { labels: DEFAULT_LABELS, reviewedOnly: false, cases: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const value = argv[i + 1];
    const take = (): string => {
      if (value === undefined) throw new Error(`${flag} needs a value`);
      i += 1;
      return value;
    };
    if (flag === "--db") options.db = take();
    else if (flag === "--api") options.api = take();
    else if (flag === "--cookie") options.cookie = take();
    else if (flag === "--labels") options.labels = pathToFileURL(take().replace(/\/?$/, "/"));
    else if (flag === "--case") options.cases.push(take());
    else if (flag === "--reviewed-only") options.reviewedOnly = true;
    else throw new Error(`unknown argument: ${flag}`);
  }
  if ((options.db === undefined) === (options.api === undefined)) throw new Error("pass exactly one of --db <postgres-url> or --api <base-url>");
  return options;
}

async function main(argv: string[]): Promise<void> {
  const options = parseArgs(argv);
  const all = readLabels(options.labels).filter(f => options.cases.length === 0 || options.cases.includes(f.case_id));
  const files = selectLabels(all, options.reviewedOnly);
  const ids = files.used.map(f => f.case_id);
  const predictions =
    options.db !== undefined
      ? await predictionsFromDb(options.db, ids)
      : await predictionsFromApi(options.api ?? "", ids, options.cookie);
  const missing = ids.filter(id => !predictions.has(id));
  const results = files.used.filter(f => predictions.has(f.case_id)).map(f => evaluateCase(f, predictions.get(f.case_id) ?? { nodes: new Set(), links: [] }));
  const source = options.db !== undefined ? `latest build per case in ${new URL(options.db).pathname.slice(1)}` : `GET /cases/{id}/modules/holders at ${options.api ?? ""}`;
  console.log(formatReport(results, files, source));
  if (missing.length > 0) {
    console.error(`No holders prediction for: ${missing.join(", ")}`);
    process.exitCode = 1;
  }
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 2;
  });
}
