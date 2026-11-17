import { modules as contractModules, type ModuleId } from "../contract/index.js";
import type { MarketReading } from "../domain/facts.js";
import { usd } from "../format/index.js";
import { template } from "../text/templates.js";

/*
 * What live mode shows where the engine has nothing to work on: modules that do not read live data
 * yet (saved cases), and the live modules when the token itself
 * could not be read (a provider down, a mint that is not a pump.fun coin). Never GRAIN's data.
 */

export const LIVE_MODULES: readonly ModuleId[] = ["overview", "security", "holders", "deployer", "funding", "social", "summary", "watchlists", "cases"];

const T = {
  notLive: template(
    "present.live.not_live",
    (p: { module: string }) => `module not live yet: ${p.module} does not read live data in this phase, so nothing is shown.`,
    [{ module: "Deployer research" }],
  ),
  notRead: template("present.live.not_read", () => "not read", [{}]),
  notLiveNote: template(
    "present.live.not_live_note",
    () => "This module is not live yet: it shows no data until it reads real sources.",
    [{}],
  ),
  noPattern: template(
    "present.live.no_pattern",
    () => "No pattern is described: this module is not live yet.",
    [{}],
  ),
  criterion: template(
    "present.live.criterion",
    () => "Criterion: share of dev allocation sold within 24 h of creation, read from the deployer's swaps, once the module is live.",
    [{}],
  ),
  attribution: template("present.live.attribution", () => "Attribution: not read while the module is not live.", [{}]),
  notReadPattern: template("present.live.not_read_pattern", () => "No pattern is described: the token could not be read.", [{}]),
  criterionLive: template(
    "present.live.criterion_live",
    () => "Criterion: share of dev allocation sold within 24 h of creation, read from the deployer's swaps.",
    [{}],
  ),
  attributionNotRead: template("present.live.attribution_not_read", () => "Attribution: not read, the token could not be read.", [{}]),
  unavailableIntro: template(
    "present.live.unavailable_intro",
    () => "The token could not be read on this attempt; market figures are shown if their source answered.",
    [{}],
  ),
  marketRow: template("present.live.market_row", (p: { value: string }) => p.value, [{ value: "$1.84M" }]),
  note: template(
    "present.live.summary_note",
    () => "Threadline explains and cross-checks public data. It does not tell you whether to buy or sell, and no score here is a guarantee of safety.",
    [{}],
  ),
};

const NAMES: Record<ModuleId, string> = {
  overview: "Token overview",
  holders: "Holder connections",
  security: "Token security",
  deployer: "Deployer research",
  funding: "Funding trace",
  social: "Social history",
  summary: "Research summary",
  watchlists: "Watchlists",
  cases: "Saved cases",
};

/** What an unread name or symbol says (the overview of a token that could not be read). */
export const NOT_READ = T.notRead({});

export type LivePresented = { payload: Record<string, unknown>; sources: string[]; partial: true; gaps: { tag: string; text: string }[] };

/** A module without live data: partial, with the gap that says so, and an empty payload in contract shape. */
export function presentNotLive(module: ModuleId): LivePresented {
  const gap = { tag: "partial", text: T.notLive({ module: NAMES[module] }) };
  const payloads: Record<ModuleId, Record<string, unknown>> = {
    overview: {},
    holders: {},
    security: {},
    deployer: {
      address: T.notRead({}),
      profile: [],
      pattern: { level: "fact", text: T.noPattern({}), criterion: T.criterion({}) },
      launches: [],
      attribution: T.attribution({}),
      connections: [],
    },
    funding: { groups: [] },
    social: { partial: true, account_id: T.notRead({}), account: [], handles: [], timeline: [], gaps: [gap], note: T.notLiveNote({}) },
    summary: { blocks: [], gaps: [gap], note: T.note({}) },
    watchlists: {},
    cases: { cases: [], live: {} },
  };
  return checked(module, { payload: payloads[module], sources: [], partial: true, gaps: [gap] });
}

/**
 * One of the phase-1 modules when the token could not be read: partial, with the reason as its gap.
 * The overview still shows the mint and any market figure whose source answered.
 */
export function presentUnavailable(module: ModuleId, input: { mint: string; reason: string; market: MarketReading[] }): LivePresented {
  const gap = { tag: "partial", text: input.reason };
  const market = (field: MarketReading["field"], k: string) => {
    const reading = input.market.find(m => m.field === field);
    return reading === undefined ? [] : [{ k, v: T.marketRow({ value: usd(reading.value) }) }];
  };
  const payloads: Partial<Record<ModuleId, Record<string, unknown>>> = {
    overview: {
      name: input.mint,
      symbol: T.notRead({}),
      chips: ["Solana"],
      intro: T.unavailableIntro({}),
      token: [
        { k: "Mint", v: input.mint, code: true },
        ...market("market_cap_usd", "Market cap"),
        ...market("volume_24h_usd", "Volume 24h"),
        ...market("liquidity_usd", "Liquidity"),
      ],
      findings: [],
      gaps: [gap],
    },
    security: { checks: [] },
    holders: { holders: T.notRead({}), supply: [], nodes: {}, links: [], groups: [] },
    deployer: {
      address: T.notRead({}),
      profile: [],
      pattern: { level: "fact", text: T.notReadPattern({}), criterion: T.criterionLive({}) },
      launches: [],
      attribution: T.attributionNotRead({}),
      connections: [],
    },
    funding: { groups: [] },
    social: { partial: true, account_id: T.notRead({}), account: [], handles: [], timeline: [], gaps: [gap], note: T.notLiveNote({}) },
    summary: { blocks: [], gaps: [gap], note: T.note({}) },
    cases: { cases: [], live: {} },
  };
  const sources = input.market.length > 0 ? ["dexscreener"] : [];
  return checked(module, { payload: payloads[module] ?? {}, sources, partial: true, gaps: [gap] });
}

function checked(module: ModuleId, presented: LivePresented): LivePresented {
  const parsed = contractModules[module].fixture.safeParse({ sources: presented.sources, ...presented.payload });
  if (!parsed.success) throw new Error(`live presenter for ${module} produced a payload outside the contract: ${parsed.error.message}`);
  return presented;
}
