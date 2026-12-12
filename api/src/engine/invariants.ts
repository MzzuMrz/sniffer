import type { Check, Gap, Group, LinkType } from "../domain/analysis.js";
import type { EvidenceLevel, ModuleId } from "../contract/index.js";
import { FUNDING_CAVEAT, violations } from "../text/policy.js";
import { markedOf } from "../text/templates.js";
import type { Context } from "./context.js";

/**
 * The evidence rules of docs/prd.md as invariants. Every link, group, finding, gap and check the
 * engine produces is built here; a constructor throws instead of producing something that breaks
 * a rule. Drafts carry evidence keys; aliases are given at the end (ADR 0013).
 */
export class InvariantError extends Error {}
export class EvidenceMismatch extends InvariantError {}

const fail = (rule: string, what: string): never => {
  throw new InvariantError(`${rule}: ${what}`);
};

/* ---- links ------------------------------------------------------------------------------------- */

export type LinkDraft = {
  rule: string;
  from: string;
  to: string;
  type: LinkType;
  level: EvidenceLevel;
  reason: string;
  caveat: string;
  /** Some caveats depend on the groups; they are rendered once the groups exist. */
  caveatWithGroups?: (groups: readonly Group[]) => string;
  title_from: string;
  keys: string[];
  gaps: string[];
  at: string;
  /**
   * False: the link is shown but never joins a group (a token transfer the receiver may not have
   * asked for: it had its own history and never used the tokens; ADR 0008, hardening).
   */
  joinsGroups?: boolean;
};

/** True when one of the transactions behind `keys` moves value directly between `a` and `b`. */
export function movesBetween(ctx: Context, keys: readonly string[], a: string, b: string): boolean {
  const signatures = new Set(keys.flatMap(key => ctx.evidence.signaturesOf(key)));
  return ctx.txs
    .filter(tx => signatures.has(tx.signature))
    .some(tx => tx.moves.some(m => (m.from === a && m.to === b) || (m.from === b && m.to === a)));
}

/** Checks the link rules. Called on creation and again once its caveat is final. */
export function checkLink(ctx: Context, link: LinkDraft): void {
  const label = `${link.rule} ${link.from}->${link.to}`;
  if (link.reason.trim() === "") fail("R1", `${label} has no reason`);
  if (link.caveat.trim() === "" && link.caveatWithGroups === undefined) fail("R1", `${label} has no caveat`);
  if (link.keys.length + link.gaps.length === 0) fail("golden rule", `${label} has neither evidence nor gap`);
  if (link.level !== "weak" && !movesBetween(ctx, link.keys, link.from, link.to)) {
    fail("R1", `${label} is ${link.level} without a transaction that moves value between its two wallets`);
  }
  if ((link.type === "shared_service" || link.type === "timing") && link.level !== "weak") {
    fail("R3", `${label} is a ${link.type} link and can only be weak`);
  }
  /* A transfer shows that supply moved, not that the two wallets are related: never a fact (ADR 0008, hardening). */
  if (link.type === "token_transfer" && link.level === "fact") fail("R1", `${label} is a token transfer at fact; it can be an indication at most`);
  if (link.type === "funding" && link.caveat !== "" && !link.caveat.includes(FUNDING_CAVEAT)) {
    fail("R2", `${label} is a funding link without the caveat that funding does not show a common owner`);
  }
  for (const text of [link.reason, link.caveat]) {
    const broken = violations(markedOf(text));
    if (broken.length > 0) fail("R6", `${label}: "${broken[0]?.match}" in "${text}"`);
  }
}

export function makeLink(ctx: Context, draft: LinkDraft): LinkDraft {
  checkLink(ctx, draft);
  ctx.out.links.push(draft);
  return draft;
}

/* ---- groups ------------------------------------------------------------------------------------ */

export function makeGroup(
  ctx: Context,
  group: { label: string; members: string[]; hubs: string[]; links: readonly LinkDraft[]; id: string },
): Group {
  if (group.members.length < 2) fail("group", `${group.label} needs at least two members`);
  for (const link of group.links) {
    if (link.level === "weak") fail("R3", `${group.label} uses a weak link (${link.from}->${link.to})`);
    if (link.joinsGroups === false) fail("R3", `${group.label} uses a link that may not join groups (${link.from}->${link.to})`);
    if (link.type === "shared_service" || link.type === "timing") fail("R3", `${group.label} uses a ${link.type} link`);
  }
  for (const member of [...group.members, ...group.hubs]) {
    if (ctx.isKnownAccount(member)) fail("R3", `${group.label} includes a known account or service (${member})`);
  }
  /* The links must join every member, through the hubs if needed. */
  const reached = new Set<string>([group.members[0] ?? ""]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const link of group.links) {
      if (reached.has(link.from) !== reached.has(link.to)) {
        reached.add(link.from);
        reached.add(link.to);
        changed = true;
      }
    }
  }
  const loose = group.members.filter(m => !reached.has(m));
  if (loose.length > 0) fail("group", `${group.label}: ${loose.join(", ")} not joined by the group's links`);
  const raw = group.members.reduce((sum, m) => sum + ctx.holding(m), 0n);
  const readAt = ctx.facts.holdings.map(h => h.read_at).sort().at(-1) ?? ctx.facts.cutoff;
  const built: Group = {
    id: group.id,
    label: group.label,
    members: group.members,
    hubs: group.hubs,
    links: [],
    raw: raw.toString(),
    read_at: readAt,
  };
  ctx.out.groups.push(built);
  ctx.groupLinks.set(built.id, [...group.links]);
  return built;
}

/* ---- findings ---------------------------------------------------------------------------------- */

export type FindingDraft = {
  claim?: { kind: "funding_return"; from: string; to: string; asset: string; raw: string };
  rule: string;
  module: ModuleId;
  level: EvidenceLevel;
  text: string;
  /** Wording for the overview headline and for the module's own list, when they differ. */
  headline_text?: string;
  module_text?: string;
  keys: string[];
  headline_keys?: string[];
  gaps: string[];
  alternatives: string[];
  confirm_with?: string;
  why?: string;
  headline?: number;
  in_summary: boolean;
};

export function makeFinding(ctx: Context, draft: FindingDraft): FindingDraft {
  if (draft.claim !== undefined) {
    const claim = draft.claim;
    const cited = new Set(draft.keys.flatMap(key => ctx.evidence.signaturesOf(key)));
    const funding = ctx.solTransfers(m => cited.has(m.tx.signature) && m.from === claim.to && m.to === claim.from && m.tx.at <= ctx.createdAt && !ctx.isDust(m.raw));
    const returned = ctx.moves(m => cited.has(m.tx.signature) && m.from === claim.from && m.to === claim.to && m.asset === claim.asset && funding.some(f => f.tx.at < m.tx.at));
    if (funding.length === 0 || returned.reduce((sum, m) => sum + BigInt(m.raw), 0n) !== BigInt(claim.raw)) throw new EvidenceMismatch("Cited movements do not support the asserted funding return");
  }
  const label = `${draft.rule} (${draft.level})`;
  if (draft.keys.length + draft.gaps.length === 0) fail("golden rule", `${label} has neither evidence nor gap`);
  if (draft.level === "fact" && draft.keys.length === 0) fail("fact", `${label} is a fact without evidence that proves it`);
  if (draft.level === "indication" && draft.alternatives.length === 0) fail("indication", `${label} names no alternative`);
  if (draft.level === "hypothesis" && draft.confirm_with === undefined) fail("hypothesis", `${label} does not say what would confirm it`);
  const texts = [draft.text, draft.headline_text, draft.module_text, draft.why, ...draft.alternatives].filter(
    (t): t is string => t !== undefined,
  );
  for (const text of texts) {
    const broken = violations(markedOf(text));
    if (broken.length > 0) fail("R6", `${label}: "${broken[0]?.match}" in "${text}"`);
  }
  ctx.out.findings.push(draft);
  return draft;
}

/* ---- gaps -------------------------------------------------------------------------------------- */

export type GapDraft = Omit<Gap, "evidence"> & { keys: string[]; overview_text?: string; module_text?: string };

export function makeGap(ctx: Context, draft: Omit<GapDraft, "id">): GapDraft {
  if (draft.text.trim() === "") fail("R4", `${draft.rule} gap has no text`);
  if (draft.kind === "trace_end" && draft.reason === undefined) fail("R4", `${draft.rule}: a trace end says why it ends`);
  for (const text of [draft.text, draft.overview_text, draft.module_text].filter((t): t is string => t !== undefined)) {
    const broken = violations(markedOf(text));
    if (broken.length > 0) fail("R6", `${draft.rule} gap: "${broken[0]?.match}" in "${text}"`);
  }
  const gap: GapDraft = { ...draft, id: ctx.nextGapId() };
  ctx.out.gaps.push(gap);
  return gap;
}

/* ---- checks ------------------------------------------------------------------------------------ */

export type CheckDraft = Omit<Check, "evidence"> & { keys: string[] };

export function makeCheck(ctx: Context, draft: CheckDraft): CheckDraft {
  if (draft.state === "unverified" && draft.gap === undefined) fail("R4", `${draft.check} is unverified without a gap`);
  if (draft.check === "third_party_score" && draft.state !== "unverified" && draft.source.trim() === "") {
    fail("R7", "a third-party score needs its source");
  }
  ctx.out.checks.push(draft);
  return draft;
}
