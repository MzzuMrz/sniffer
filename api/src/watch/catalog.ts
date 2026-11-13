import type { WatchKind } from "../contract/index.js";

/**
 * The watch rules by id, with their parameters (contract-changes.md C06, ADR 0021). The initial
 * catalog is web/js/data.js's WATCH_RULES: each label there is one rule here, with its default
 * parameters. A watch stores its rules by id; the text the contract shows (`rule`) is derived from
 * them. Older free-text rules (the seed's) are resolved against this catalog: a text that names no
 * rule is not guessed.
 */

export type RuleParams = Record<string, string | number>;
export type CatalogRule = {
  rule_id: string;
  kind: WatchKind;
  /** The label of web/js/data.js WATCH_RULES, for the default parameters. */
  label: string;
  params: RuleParams;
  /** How the watch service sees it: a webhook of the chain, or a job that reads periodically. */
  via: "webhook" | "job";
  /** The label for other parameters. */
  labelFor: (params: RuleParams) => string;
};
export type WatchRule = { rule_id: string; params: RuleParams; label: string };

const sol = (lamports: string | number): string => {
  const value = Number(lamports) / 1e9;
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
};

export const WATCH_RULE_CATALOG: readonly CatalogRule[] = [
  { rule_id: "token.cluster_change_over", kind: "token", label: "cluster changes by more than 0.5%", params: { min_pct: 0.5 }, via: "job", labelFor: p => `cluster changes by more than ${String(p["min_pct"] ?? 0.5)}%` },
  { rule_id: "token.authority_or_metadata_change", kind: "token", label: "authority or metadata changes", params: {}, via: "webhook", labelFor: () => "authority or metadata changes" },
  { rule_id: "token.new_pool", kind: "token", label: "a new pool appears", params: {}, via: "webhook", labelFor: () => "a new pool appears" },
  { rule_id: "wallet.creates_token", kind: "wallet", label: "creates a token", params: {}, via: "webhook", labelFor: () => "creates a token" },
  {
    rule_id: "wallet.sends_sol_over",
    kind: "wallet",
    label: "sends more than 5 SOL",
    params: { min_lamports: "5000000000" },
    via: "webhook",
    labelFor: p => `sends more than ${sol(p["min_lamports"] ?? "5000000000")} SOL`,
  },
  { rule_id: "wallet.funds_fresh_wallet", kind: "wallet", label: "funds a never-active wallet", params: {}, via: "webhook", labelFor: () => "funds a never-active wallet" },
  { rule_id: "account.profile_change", kind: "account", label: "username or bio changes", params: {}, via: "job", labelFor: () => "username or bio changes" },
  { rule_id: "account.posts_about_mint", kind: "account", label: "posts about the mint", params: {}, via: "job", labelFor: () => "posts about the mint" },
  { rule_id: "account.new_capture", kind: "account", label: "new archive capture", params: {}, via: "job", labelFor: () => "new archive capture" },
];

export const ruleById = (id: string): CatalogRule | undefined => WATCH_RULE_CATALOG.find(r => r.rule_id === id);

/** Wordings of the same rules in older free text (the seed), each with how to read its parameter. */
const ALIASES: { kind: WatchKind; pattern: RegExp; rule_id: string; params?: (m: RegExpExecArray) => RuleParams }[] = [
  { kind: "token", pattern: /^cluster(?: [a-z])? changes by more than ([\d.]+)%$/i, rule_id: "token.cluster_change_over", params: m => ({ min_pct: Number(m[1]) }) },
  { kind: "token", pattern: /^(?:a )?new pool(?: appears)?$/i, rule_id: "token.new_pool" },
  { kind: "wallet", pattern: /^sends more than ([\d.]+) SOL$/i, rule_id: "wallet.sends_sol_over", params: m => ({ min_lamports: String(Math.round(Number(m[1]) * 1e9)) }) },
  { kind: "wallet", pattern: /^funds a (?:never-active wallet|wallet that has never been active)$/i, rule_id: "wallet.funds_fresh_wallet" },
  { kind: "account", pattern: /^username(?:, name)?(?:,| or) bio(?: or link)? changes$/i, rule_id: "account.profile_change" },
];

/** One rule text of a kind as a rule by id, or null when it names no rule of the catalog. */
export function resolveRule(kind: WatchKind, text: string): WatchRule | null {
  const clean = text.trim();
  const exact = WATCH_RULE_CATALOG.find(r => r.kind === kind && r.label === clean);
  if (exact !== undefined) return { rule_id: exact.rule_id, params: { ...exact.params }, label: exact.label };
  for (const alias of ALIASES.filter(a => a.kind === kind)) {
    const m = alias.pattern.exec(clean);
    const rule = ruleById(alias.rule_id);
    if (m === null || rule === undefined) continue;
    const params = { ...rule.params, ...alias.params?.(m) };
    return { rule_id: rule.rule_id, params, label: clean };
  }
  return null;
}

/** A watch's text (one rule, or several joined by " · ") as rules by id; texts that name none are left out. */
export const resolveRules = (kind: WatchKind, text: string): WatchRule[] =>
  text
    .split(" · ")
    .map(part => resolveRule(kind, part))
    .filter((r): r is WatchRule => r !== null);

/** A rule by id with its parameters, as a watch stores it (null if the id is not a rule of that kind). */
export function ruleFromId(kind: WatchKind, ruleId: string, params: RuleParams = {}): WatchRule | null {
  const rule = ruleById(ruleId);
  if (rule === undefined || rule.kind !== kind) return null;
  const merged = { ...rule.params, ...params };
  return { rule_id: rule.rule_id, params: merged, label: rule.labelFor(merged) };
}

/** What a watch's target is, complete, from its display text: an address or mint, or a handle. */
export function targetRef(kind: WatchKind, target: string, resolve: (kind: WatchKind, target: string) => { address?: string; mint?: string; handle?: string } | null): { address?: string; mint?: string; handle?: string } | null {
  const clean = target.trim();
  if (kind === "account") {
    const handle = /^@?([A-Za-z0-9_]{1,15})$/.exec(clean)?.[1];
    return handle === undefined ? null : { handle, ...resolve(kind, clean) };
  }
  if (/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(clean)) return kind === "token" ? { mint: clean } : { address: clean };
  return resolve(kind, clean);
}
