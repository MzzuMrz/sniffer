import type { ModuleId } from "../contract/index.js";
import type { Check, Finding, Group, Link } from "../domain/analysis.js";
import { percent, shareValue } from "../format/index.js";
import type { Presenting } from "../presenters/context.js";
import { presentSecurity } from "../presenters/security.js";
import { template } from "../text/templates.js";

/*
 * The case in short (contract-changes.md C26, docs/signals/prompt.md, ADR 0029): what looks off, what
 * looks fine and what could not be checked, in plain words, each line with its evidence level and the
 * evidence behind it. Every line is a rule over the engine's analysis, never text written for a token:
 * the title is a fixed template, the "why" is the engine's or the presenter's own wording (already under
 * the language policy). No line is a score or a verdict; a third-party score is never a line (rule 6).
 * Hypotheses stay in the research summary: a line here is a fact or an indication, or says what is
 * missing.
 */

export type SignalKind = "off" | "ok" | "na";
export type Signal = {
  id: string;
  kind: SignalKind;
  title: string;
  why: string;
  level: "fact" | "indication" | "hypothesis" | "weak" | null;
  ev: string[];
  module: ModuleId;
  /** Lower comes first within its kind. */
  priority: number;
  /** The phrase the gist uses, lower case. Only `off` lines have one. */
  short?: string;
};

const title = <P>(id: string, render: (p: P) => string, examples: readonly NoInfer<P>[]) => template(`signal.${id}`, render, examples);

const T = {
  commonFunder: title("common_funder", () => "One wallet funded the creator and early buyers", [{}]),
  commonFunderShort: title("common_funder.short", () => "one wallet funded the creator and early buyers", [{}]),
  coordination: title("coordination", () => "Wallets funded by one source bought within minutes", [{}]),
  linkedShare: title("linked_share", (p: { pct: string }) => `Linked wallets hold ${p.pct}% of the supply`, [{ pct: "18.4" }]),
  linkedShareShort: title("linked_share.short", (p: { pct: string }) => `linked wallets hold ${p.pct}% of the supply`, [{ pct: "18.4" }]),
  linkedShareWhy: title(
    "linked_share.why",
    (p: { wallets: number; label: string }) =>
      `${p.label}: ${p.wallets} wallets tied by transactions (shared funding or direct transfers), not by timing alone. Funding shows a relationship; on its own it does not show who controls the wallets.`,
    [{ wallets: 4, label: "Cluster A" }],
  ),
  twoWay: title("two_way", () => "Value moved back from the creator to its funder", [{}]),
  twoWayShort: title("two_way.short", () => "value moved back from the creator to its funder", [{}]),
  pattern: title("creator_history", () => "The creator's earlier launches show a pattern", [{}]),
  patternShort: title("creator_history.short", () => "the creator's earlier launches show a pattern", [{}]),
  /* The finding speaks from half of them (launchFadeMinShare 50): "most" would overstate 3 of 6. */
  launchOutcomes: title("launch_outcomes", () => "At least half of the creator's earlier launches stopped trading soon after launch", [{}]),
  launchOutcomesShort: title("launch_outcomes.short", () => "at least half of the creator's earlier launches stopped trading soon after launch", [{}]),
  postVsChain: title("post_vs_chain", () => "A post of the linked account next to what the chain shows", [{}]),
  promotions: title("promotions", () => "The linked account promoted earlier launches under other names", [{}]),
  discrepancy: title("third_party_discrepancy", () => "A third-party check disagrees with the chain", [{}]),
  seenBefore: title("seen_before", () => "Wallets of this case appear in earlier cases", [{}]),
  seenBeforeShort: title("seen_before.short", () => "wallets of this case appear in earlier cases", [{}]),
  cosigned: title("launch_cosigned", () => "The creator signed other wallets' buys at launch", [{}]),
  cosignedShort: title("launch_cosigned.short", () => "the creator signed other wallets' buys at launch", [{}]),
  feePayer: title("launch_fee_payer", () => "The creator paid other buyers' fees at launch", [{}]),
  feePayerShort: title("launch_fee_payer.short", () => "the creator paid other buyers' fees at launch", [{}]),
  sameBlock: title("launch_same_block", () => "Wallets bought in the same block as the creation", [{}]),
  sameBlockShort: title("launch_same_block.short", () => "wallets bought in the same block as the creation", [{}]),
  mintOk: title("mint.ok", () => "The mint authority is revoked", [{}]),
  mintOff: title("mint.off", () => "The mint authority can still create tokens", [{}]),
  mintNa: title("mint.na", () => "Whether more tokens can be minted could not be read", [{}]),
  freezeOk: title("freeze.ok", () => "The freeze authority is revoked", [{}]),
  freezeOff: title("freeze.off", () => "An authority can still freeze balances", [{}]),
  freezeNa: title("freeze.na", () => "Whether balances can be frozen could not be read", [{}]),
  metadataOk: title("metadata.ok", () => "The onchain metadata is immutable", [{}]),
  metadataOff: title("metadata.off", () => "Name, logo and links can still be changed", [{}]),
  metadataNa: title("metadata.na", () => "Whether name, logo and links can change could not be read", [{}]),
  fees: title("transfer_fee", () => "Transfers carry a fee or a hook", [{}]),
  concentration: title("concentration", () => "A few wallets hold a large share of the supply", [{}]),
  liquidityOk: title("liquidity.ok", () => "The observed migration LP tokens were burned", [{}]),
  liquidityOff: title("liquidity.off", () => "The pool's liquidity can still be withdrawn", [{}]),
  curve: title("liquidity.curve", () => "Still on pump.fun's curve: there is no pool yet", [{}]),
  curveWhy: title(
    "liquidity.curve.why",
    () => "Until the token migrates, trades go through the bonding curve; liquidity and price impact apply once there is a pool.",
    [{}],
  ),
  offchain: title("offchain", () => "Deals made off-chain", [{}]),
  social: title("social", () => "Part of the linked account's history could not be read", [{}]),
  gistOne: title("gist.one", (p: { a: string }) => `${cap(p.a)}.`, [{ a: "one wallet funded the creator and early buyers" }]),
  gistTwo: title("gist.two", (p: { a: string; b: string }) => `${cap(p.a)}, and ${p.b}.`, [{ a: "one wallet funded the creator and early buyers", b: "linked wallets hold 18.4% of the supply" }]),
  gistThree: title(
    "gist.three",
    (p: { a: string; b: string; c: string }) => `${cap(p.a)}, ${p.b}, and ${p.c}.`,
    [{ a: "one wallet funded the creator and early buyers", b: "linked wallets hold 18.4% of the supply", c: "value moved back from the creator to its funder" }],
  ),
  gistNothing: title("gist.nothing", () => "Nothing stood out in what we could read. Here is what we checked.", [{}]),
  gistReading: title("gist.reading", (p: { rest: string }) => `Still reading this token. What we found so far: ${p.rest}`, [{ rest: "Nothing stood out in what we could read." }]),
  gistEmpty: title("gist.empty", () => "We couldn't read enough of this token to say anything. Try again in a few minutes.", [{}]),
  gistNothingYet: title("gist.nothing_yet", () => "nothing yet, its modules open as they finish.", [{}]),
  failed: title("module_failed", (p: { what: string }) => `We couldn't read ${p.what} this time`, [{ what: "the holder list" }]),
};

function cap(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** A finding as a line: the rule says the title, the engine's own text says why. */
const FINDING_LINES: Record<string, { kind: SignalKind; priority: number; title: () => string; short?: () => string }> = {
  "finding.seen_before": { kind: "off", priority: 8, title: () => T.seenBefore({}), short: () => T.seenBeforeShort({}) },
  "finding.launch_cosigned": { kind: "off", priority: 5, title: () => T.cosigned({}), short: () => T.cosignedShort({}) },
  "finding.launch_fee_payer": { kind: "off", priority: 6, title: () => T.feePayer({}), short: () => T.feePayerShort({}) },
  "finding.launch_same_block": { kind: "off", priority: 12, title: () => T.sameBlock({}), short: () => T.sameBlockShort({}) },
  "finding.common_funder_launch": { kind: "off", priority: 10, title: () => T.commonFunder({}), short: () => T.commonFunderShort({}) },
  "finding.group_coordination": { kind: "off", priority: 20, title: () => T.coordination({}) },
  "finding.two_way_flow": { kind: "off", priority: 30, title: () => T.twoWay({}), short: () => T.twoWayShort({}) },
  "finding.deployer_pattern": { kind: "off", priority: 40, title: () => T.pattern({}), short: () => T.patternShort({}) },
  "finding.launch_outcomes": { kind: "off", priority: 45, title: () => T.launchOutcomes({}), short: () => T.launchOutcomesShort({}) },
  "finding.post_vs_chain": { kind: "off", priority: 50, title: () => T.postVsChain({}) },
  "finding.account_promotions": { kind: "off", priority: 60, title: () => T.promotions({}) },
  "finding.third_party_discrepancy": { kind: "off", priority: 70, title: () => T.discrepancy({}) },
};

/** Only findings with this much support become a line; hypotheses stay in the summary. */
const LINE_LEVELS = new Set(["fact", "indication"]);
/** A group of linked wallets is a line from this share of supply (docs/signals/prompt.md, linked-share). */
const LINKED_SHARE_MIN = 10;
const MAX_GROUPS = 3;

function findingLines(p: Presenting): Signal[] {
  return p.analysis.findings.flatMap((f: Finding): Signal[] => {
    const line = FINDING_LINES[f.rule];
    if (["finding.accounting", "finding.prior_sale"].includes(f.rule) || (f.rule === "finding.dev_buy" && p.facts.history_reads !== undefined)) return [{
      id: `${f.rule}-${f.id}`, kind: "off", title: f.text, short: f.text, why: f.why ?? "", level: f.level, ev: p.ev(f.evidence), module: f.module, priority: f.rule === "finding.accounting" ? 1 : 2,
    }];
    if (line === undefined || !LINE_LEVELS.has(f.level)) return [];
    return [{
      id: `${f.rule.replace(/^finding\./, "")}-${f.id}`,
      kind: line.kind,
      title: line.title(),
      /* The finding's sentence, and its own "why" where it has one (a caveat, like the memory's selection bias). */
      why: [f.module_text ?? f.text, f.why].filter((t): t is string => t !== undefined).join(" "),
      level: f.level,
      ev: p.ev(f.evidence),
      module: f.module,
      priority: line.priority,
      ...(line.short === undefined ? {} : { short: line.short() }),
    }];
  });
}

function groupLines(p: Presenting): Signal[] {
  const linkById = new Map(p.analysis.links.map((l: Link) => [l.id, l]));
  const groups = p.analysis.groups
    .map((g: Group) => ({ g, pct: p.supply === 0n ? 0 : shareValue(g.raw, p.supply) }))
    .filter(x => x.pct >= LINKED_SHARE_MIN)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, MAX_GROUPS);
  return groups.map(({ g, pct }, i) => {
    const links = g.links.flatMap(id => {
      const link = linkById.get(id);
      return link === undefined ? [] : [link];
    });
    /* As strong as its weakest link: a group of facts is a fact, one indication makes it an indication. */
    const level = links.length > 0 && links.every(l => l.level === "fact") ? "fact" : "indication";
    const shown = percent(pct);
    return {
      id: `linked-share-${i + 1}`,
      kind: "off" as const,
      title: T.linkedShare({ pct: shown }),
      why: T.linkedShareWhy({ wallets: g.members.length, label: g.label }),
      level,
      ev: p.ev([...new Set(links.flatMap(l => l.evidence))]).slice(0, 6),
      module: "holders" as const,
      priority: 15 + i,
      short: T.linkedShareShort({ pct: shown }),
    };
  });
}

/** A check as a line, worded by its state; the security module's own sentence says why. */
function checkLines(p: Presenting): Signal[] {
  const rows = presentSecurity(p).payload["checks"] as { text?: string }[];
  const lines: Signal[] = [];
  p.analysis.checks.forEach((c: Check, i: number) => {
    const why = rows[i]?.text ?? "";
    const ev = p.ev(c.evidence);
    const add = (kind: SignalKind, text: string, priority: number) =>
      lines.push({ id: `${c.check}`, kind, title: text, why, level: kind === "na" ? null : "fact", ev, module: "security", priority });
    switch (c.check) {
      case "mint_authority":
        add(c.state === "clear" ? "ok" : c.state === "unverified" ? "na" : "off", c.state === "clear" ? T.mintOk({}) : c.state === "unverified" ? T.mintNa({}) : T.mintOff({}), 100);
        break;
      case "freeze_authority":
        add(c.state === "clear" ? "ok" : c.state === "unverified" ? "na" : "off", c.state === "clear" ? T.freezeOk({}) : c.state === "unverified" ? T.freezeNa({}) : T.freezeOff({}), 101);
        break;
      case "metadata_mutable":
        add(c.state === "clear" ? "ok" : c.state === "unverified" ? "na" : "off", c.state === "clear" ? T.metadataOk({}) : c.state === "unverified" ? T.metadataNa({}) : T.metadataOff({}), 102);
        break;
      case "transfer_fees":
        /* No extensions: nothing to say (docs/signals/prompt.md, transfer-fee). */
        if (c.state === "detected") add("off", T.fees({}), 80);
        break;
      case "holder_concentration":
        if (c.state === "detected") add("off", T.concentration({}), 85);
        break;
      case "liquidity":
        if (c.observed["lp_burned"] === true) add("ok", T.liquidityOk({}), 103);
        else if (c.observed["lp_burned"] === false) add("off", T.liquidityOff({}), 90);
        break;
      case "offchain_allocations":
        add("na", T.offchain({}), 200);
        break;
      /* A third party's score or check is never a line: it keeps its source in Token security (rule 6). */
      case "third_party_score":
      case "third_party_check":
        break;
    }
  });
  /* Only a pump.fun coin has a curve to still be on (ADR 0036). */
  if (p.facts.token.migrated_at === null && p.facts.token.bonding_curve !== null) {
    lines.push({ id: "liquidity-curve", kind: "na", title: T.curve({}), why: T.curveWhy({}), level: null, ev: [], module: "overview", priority: 190 });
  }
  return lines;
}

function socialLines(p: Presenting): Signal[] {
  const gap = p.analysis.gaps.find(g => g.module === "social");
  if (gap === undefined) return [];
  return [{ id: "social-unread", kind: "na", title: T.social({}), why: gap.module_text ?? gap.text, level: null, ev: [], module: "social", priority: 210 }];
}

/** Every line the case's analysis supports, before the request decides what is complete. */
export function signalsOf(p: Presenting): Signal[] {
  const accounting = p.analysis.gaps.filter(g => ["finding.accounting", "check.curve_sanity"].includes(g.rule)).map((g, i): Signal => ({ id: `accounting-open-${i}`, kind: "na", title: g.text, why: "", level: null, ev: p.ev(g.evidence), module: g.module, priority: 3 }));
  return [...findingLines(p), ...accounting, ...groupLines(p), ...checkLines(p), ...socialLines(p)];
}

/* ---- the answer of GET /cases/{id}/signals --------------------------------------------------------- */

export type SignalsAnswer = {
  gist: string;
  counts: { off: number; ok: number; na: number };
  complete: boolean;
  items: { id: string; kind: SignalKind; title: string; why: string; level: Signal["level"]; ev: string[]; module: ModuleId }[];
  more: number;
};

const ORDER: Record<SignalKind, number> = { off: 0, ok: 1, na: 2 };
/** At most this many lines; the rest is counted in `more` (docs/signals/prompt.md, extreme cases). */
export const MAX_SIGNALS = 15;
const FAILED_WHAT: Partial<Record<ModuleId, string>> = {
  overview: "the token's accounts",
  holders: "the holder list",
  security: "the token's security checks",
  deployer: "the creator's history",
  funding: "where the money came from",
  social: "the linked account",
};

/**
 * The lines in their order (off, ok, na; then priority, then id: the same order on every read), the
 * modules that failed as lines of what could not be checked, the counts and the gist.
 * @param lines  what the summary's analysis supports (empty while the summary is not built)
 * @param statuses  the status of every module of the build
 */
export function answerOf(lines: readonly Signal[], statuses: Partial<Record<ModuleId, string>>): SignalsAnswer {
  const failed: Signal[] = Object.entries(FAILED_WHAT).flatMap(([module, what]) =>
    statuses[module as ModuleId] === "failed"
      ? [{ id: `failed-${module}`, kind: "na" as const, title: T.failed({ what }), why: "", level: null, ev: [], module: module as ModuleId, priority: 300 }]
      : [],
  );
  const sorted = [...lines, ...failed].sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.priority - b.priority || a.id.localeCompare(b.id));
  const shown = sorted.slice(0, MAX_SIGNALS);
  const counts = { off: 0, ok: 0, na: 0 };
  for (const s of sorted) counts[s.kind] += 1;
  const complete = Object.values(statuses).every(s => s !== "queued" && s !== "building");
  const shorts = sorted.filter(s => s.kind === "off" && s.short !== undefined).map(s => s.short ?? "").slice(0, 3);
  const [a, b, c] = shorts;
  const said =
    sorted.length === 0
      ? T.gistEmpty({})
      : a === undefined
        ? T.gistNothing({})
        : b === undefined
          ? T.gistOne({ a })
          : c === undefined
            ? T.gistTwo({ a, b })
            : T.gistThree({ a, b, c });
  return {
    gist: complete ? said : T.gistReading({ rest: sorted.length === 0 ? T.gistNothingYet({}) : said }),
    counts,
    complete,
    items: shown.map(({ id, kind, title: t, why, level, ev, module }) => ({ id, kind, title: t, why, level, ev, module })),
    more: sorted.length - shown.length,
  };
}
