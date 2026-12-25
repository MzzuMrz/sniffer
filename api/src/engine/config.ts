/**
 * Every threshold the engine uses, with its unit, where it comes from and why. Rules read these by
 * name; no rule has a number of its own. Changing a value is an ADR (docs/backend/decisions).
 * docs/backend/engine.md prints this table.
 */
export type Threshold = { value: number; unit: string; source: string; why: string };

export const ENGINE_CONFIG = {
  timingWindowSeconds: {
    value: 120,
    unit: "s",
    source: "ADR 0008",
    why: "Two buys within two minutes, or in the same slot, are a timing coincidence worth showing as a weak link. Wider windows catch ordinary launch-day traffic.",
  },
  sharedServiceWindowMinutes: {
    value: 60,
    unit: "min",
    source: "ADR 0008, set with cases B and C",
    why: "Two wallets that withdrew from the same labeled service within an hour are shown as a weak link. Case B expects the pair 39 minutes apart and no pair 3 days apart (holders 5 and 8); GRAIN and C have pairs 2 minutes and about 1.5 minutes apart.",
  },
  evidenceGroupWindowMinutes: {
    value: 10,
    unit: "min",
    source: "ADR 0008 (coordination window)",
    why: "Withdrawals or buys of one pattern that fall within ten minutes are one piece of evidence (C: three withdrawals in 3 minutes; GRAIN: three buys in 3 minutes). Further apart, each stays its own (B: 39 minutes).",
  },
  coordinationWindowMinutes: {
    value: 10,
    unit: "min",
    source: "ADR 0008",
    why: "A group whose members were funded by one wallet and bought within ten minutes is an indication of coordination, always with the alternative of a payout service.",
  },
  minFundingLamports: {
    value: 10_000_000,
    unit: "lamports",
    source: "ADR 0008",
    why: "Transfers under 0.01 SOL are dust and memo spam; they never create a funding link.",
  },
  minTokenTransferBps: {
    value: 10,
    unit: "basis points of supply",
    source: "ADR 0008 (amended, hardening): audit, Anexo A, P1 and P2",
    why: "A transfer of the case token under 0.1% of supply is weak and never joins a group: receiving is unilateral, and in phase 1 676 of 1,208 token links were under 0.05% (shown as 0.0%), each one a free way to put any holder in a cluster.",
  },
  freshWalletHours: {
    value: 24,
    unit: "h",
    source: "ADR 0008",
    why: "A wallet whose first transaction is less than a day before the move is fresh. It is a detail of the link, never a link.",
  },
  traceDepthBackward: {
    value: 3,
    unit: "hops",
    source: "research/prd-answers.md (9), ADR 0012; TRACE_DEPTH_BACKWARD in live mode",
    why: "Backward from the deployer and from each group funder, three hops reach the origin in GRAIN (exchange, hop, funder) and keep the cost bounded. Live mode reads it from the environment.",
  },
  traceDepthForward: {
    value: 3,
    unit: "hops",
    source: "research/prd-answers.md (9), ADR 0018; TRACE_DEPTH_FORWARD in live mode",
    why: "Forward from the deployer and group members, as many hops as backward (prd-answers.md); ADR 0012 had two. GRAIN, B and C come out the same with either. Live mode reads it from the environment.",
  },
  traceCoverage: {
    value: 0.9,
    unit: "share",
    source: "ADR 0012",
    why: "Per wallet, follow the inflows that add up to 90% of what it moved toward the case; the rest is a gap with its amount and origin.",
  },
  traceMaxInflows: {
    value: 5,
    unit: "inflows",
    source: "ADR 0012",
    why: "At most five inflows per wallet are followed, to bound the cost per case.",
  },
  traceMaxOutflows: {
    value: 5,
    unit: "outflows",
    source: "ADR 0018",
    why: "Forward, the five largest SOL transfers out of each wallet after the launch (or after it received the funds) are followed; the others are one gap per wallet with their count and total. Same bound as backward.",
  },
  patternMinLaunches: {
    value: 3,
    unit: "launches",
    source: "contract-changes.md, case B",
    why: "Below three earlier launches there is no pattern to describe; deployer.pattern says so.",
  },
  patternExitHours: {
    value: 24,
    unit: "h",
    source: "data.js deployer.pattern criterion",
    why: "The pattern counts launches where the deployer sold its whole allocation within 24 hours of creation.",
  },
  launchFadeDays: {
    value: 7,
    unit: "d",
    source: "ADR 0037",
    why: "An earlier launch faded when its last active day (volume at least 1% of its busiest day, per its market history) came less than seven days after its creation. Launches younger than seven days at the read are not counted either way.",
  },
  launchLongDays: {
    value: 30,
    unit: "d",
    source: "ADR 0038",
    why: "The deployer's profile also says how many earlier launches still traded in earnest 30 days after their creation, the survival study's longest horizon. Launches younger than thirty days at the read are not counted either way.",
  },
  launchFadeMinShare: {
    value: 50,
    unit: "% of launches",
    source: "ADR 0037",
    why: "The finding speaks when at least half of the earlier launches with a market history faded; fewer is how launches usually go, not something about this deployer.",
  },
  holderMapMinPct: {
    value: 2,
    unit: "% of supply",
    source: "holder map readability",
    why: "Holders of at least 2% of supply are drawn even without links; smaller ones only when a link or a role puts them on the map.",
  },
  concentrationDetectedPct: {
    value: 20,
    unit: "% of supply",
    source: "cases B and C; research/landscape.md",
    why: "A top 10 above 20% of supply outside pools and labeled accounts is detected; below, it is context. B (9.8%) is context, C (23.6%) is detected. GMGN's public check uses 30%; this figure already excludes pools and labeled accounts.",
  },
  priceImpactSellPct: {
    value: 2,
    unit: "% of supply",
    source: "data.js security.checks Liquidity",
    why: "The liquidity check states what selling this share of supply into the pool does to the price.",
  },
  shallowLiquidityRatio: {
    value: 0.1,
    unit: "liquidity / market cap",
    source: "data.js security.checks Liquidity",
    why: "Pool liquidity under a tenth of the market cap is described as shallow against it; above, as deep. A description, not a verdict.",
  },
  captureGapDays: {
    value: 14,
    unit: "days",
    source: "social history",
    why: "Two archive captures more than two weeks apart leave a window in which changes are unknown; it is a gap.",
  },
  timelineAfterLastPostHours: {
    value: 24,
    unit: "h",
    source: "social history",
    why: "The social timeline shows the deployer's and the group's onchain events from the create until a day after the last post that bears on the case.",
  },
  promotionWindowDays: {
    value: 3,
    unit: "days",
    source: "social history",
    why: "A post that names a token within three days of its creation counts as promoting that launch.",
  },
  clusterChangePct: {
    value: 0.5,
    unit: "% of supply",
    source: "domain-model.md, rule token.group_share_change",
    why: "A group's share moving more than half a percent fires the watch rule. Consumed by the watch engine (stage 9).",
  },
} as const satisfies Record<string, Threshold>;

export type ThresholdName = keyof typeof ENGINE_CONFIG;
export type EngineConfig = Record<ThresholdName, Threshold>;

/** The engine's thresholds with some values set from the environment (live mode: the trace depth). */
export function withThresholds(values: Partial<Record<ThresholdName, { value: number; source: string }>>): EngineConfig {
  const config: EngineConfig = { ...ENGINE_CONFIG };
  for (const [name, set] of Object.entries(values) as [ThresholdName, { value: number; source: string } | undefined][]) {
    if (set !== undefined) config[name] = { ...ENGINE_CONFIG[name], value: set.value, source: set.source };
  }
  return config;
}
