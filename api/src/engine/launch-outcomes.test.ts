import { describe, expect, it } from "vitest";
import type { CaseFacts } from "../domain/facts.js";
import { grainFacts, W } from "../domain/fixtures/grain.js";
import { presentCase } from "../presenters/index.js";
import { analyzeCase } from "./analyze.js";
import { ENGINE_CONFIG } from "./config.js";

/*
 * What happened to the deployer's earlier launches (ADR 0037), on GRAIN's three earlier launches
 * (MOSS 2026-01-08, TALLOW 2026-02-02, BRINE 2026-02-19) given a market history as CoinGecko's
 * would be: the finding, its thresholds at their edges, and the deployer's profile and launch rows.
 */

const READ_AT = "2026-10-19T14:22:00Z";
const RULE = "finding.launch_outcomes";

/** GRAIN with a market history for the launches given: their last active day (null: none). */
function withHistories(last: Partial<Record<"MOSS" | "TALLOW" | "BRINE", string | null>>, edit?: (facts: CaseFacts) => void): CaseFacts {
  /* grainFacts() shares its arrays between calls: a copy, as the threshold tests do. */
  const facts = structuredClone(grainFacts());
  for (const launch of facts.launches) {
    const day = last[launch.symbol as keyof typeof last];
    if (day === undefined) continue;
    launch.activity = { last_active_at: day, active_days: day === null ? 0 : 2, source: "coingecko", read_at: READ_AT };
    if (launch.peak_market_cap_usd !== null) launch.peak_market_cap_usd = { ...launch.peak_market_cap_usd, source: "coingecko", read_at: READ_AT };
  }
  edit?.(facts);
  return facts;
}

const finding = (facts: CaseFacts) => analyzeCase(facts).findings.find(f => f.rule === RULE);
const deployer = (facts: CaseFacts) => presentCase({ facts, analysis: analyzeCase(facts), view: null, saved: [] }).modules.deployer;

/** All three faded within days: MOSS on its second day, TALLOW on launch day, BRINE after four days. */
const FADED = { MOSS: "2026-01-09T00:00:00Z", TALLOW: "2026-02-02T00:00:00Z", BRINE: "2026-02-23T00:00:00Z" } as const;

describe("finding.launch_outcomes (ADR 0037)", () => {
  it("says in how many launches trading faded, with the highest peak among them, as an indication", () => {
    const f = finding(withHistories(FADED));
    expect(f).toMatchObject({ level: "indication", module: "deployer", in_summary: true });
    expect(f?.text).toBe(
      "In three of its three earlier launches with a market history, trading faded within 7 days of creation, by CoinGecko's daily volumes. The highest peak among them was $1.1M (BRINE, 2026-02-24).",
    );
    expect(f?.alternatives).toEqual(["The observed volumes describe these markets, not the deployer's intent. No comparison with all launchpad tokens is established here."]);
    /* It cites the creation of each launch it counts. */
    expect(f?.evidence).toHaveLength(3);
  });

  it("never names a verdict", () => {
    const f = finding(withHistories(FADED));
    expect(`${f?.text} ${f?.module_text} ${f?.alternatives.join(" ")}`).not.toMatch(/\b(rug|scam|dead|died|fraud|malicious|dump)/i);
  });

  it("without market histories (CoinGecko off, or the demo's data.js), no finding", () => {
    expect(finding(grainFacts())).toBeUndefined();
  });

  it(`patternMinLaunches (${ENGINE_CONFIG.patternMinLaunches.value}): two launches with a history are not enough`, () => {
    expect(finding(withHistories({ MOSS: FADED.MOSS, TALLOW: FADED.TALLOW }))).toBeUndefined();
  });

  it(`launchFadeDays (${ENGINE_CONFIG.launchFadeDays.value}): a last active day starting before creation + 7 days faded, the next day did not`, () => {
    /* MOSS was created 2026-01-08 15:02:40: its seventh day after is 01-15, which starts before 01-15 15:02:40. */
    const at = (moss: string) => finding(withHistories({ ...FADED, MOSS: moss }))?.text ?? "";
    expect(at("2026-01-15T00:00:00Z")).toMatch(/^In three of its three /);
    expect(at("2026-01-16T00:00:00Z")).toMatch(/^In two of its three /);
  });

  it(`launchFadeMinShare (${ENGINE_CONFIG.launchFadeMinShare.value}%): 2 of 4 faded speaks, 1 of 3 does not`, () => {
    const four = withHistories({ ...FADED, BRINE: "2026-10-18T00:00:00Z" }, facts => {
      const brine = facts.launches.find(l => l.symbol === "BRINE");
      if (brine === undefined) throw new Error("GRAIN has BRINE");
      facts.launches.push({ ...structuredClone(brine), mint: `${W.brine.slice(0, -4)}aaaa`, symbol: "BRINE2", activity: { last_active_at: "2026-10-18T00:00:00Z", active_days: 2, source: "coingecko", read_at: READ_AT } });
    });
    expect(finding(four)?.text).toMatch(/^In two of its four earlier launches/);
    expect(finding(withHistories({ MOSS: FADED.MOSS, TALLOW: "2026-10-18T00:00:00Z", BRINE: "2026-10-18T00:00:00Z" }))).toBeUndefined();
  });

  it("a launch younger than the window at the read is not counted: it could not have faded yet", () => {
    /* BRINE read 6 days after its creation: two launches left, under patternMinLaunches. */
    const young = withHistories(FADED, facts => {
      const brine = facts.launches.find(l => l.symbol === "BRINE");
      if (brine?.activity !== null && brine?.activity !== undefined) brine.activity.read_at = "2026-02-25T18:00:31Z";
    });
    expect(finding(young)).toBeUndefined();
  });

  it("no day of real trading counts as faded", () => {
    expect(finding(withHistories({ ...FADED, BRINE: null }))?.text).toMatch(/^In three of its three /);
  });
});

describe("the deployer's profile and launch rows with market histories (C33)", () => {
  it("adds the best earlier peak and how many still traded after 7 days, attributed to CoinGecko", () => {
    const module = deployer(withHistories({ ...FADED, BRINE: "2026-10-18T00:00:00Z" }));
    const profile = module.payload["profile"] as { k: string; v: string; note?: string }[];
    expect(profile.slice(-3)).toEqual([
      { k: "Earlier launches' best peak", v: "$1.1M", note: "BRINE on 2026-02-24 · daily high times today's supply · data provided by CoinGecko" },
      { k: "Still trading after 7 days", v: "1 of 3 earlier launches", note: "at least one observed day at or after the threshold with volume >= 1% of the busiest observed day; this does not prove uninterrupted trading · data provided by CoinGecko" },
      { k: "Still trading after 30 days", v: "1 of 3 earlier launches", note: "at least one observed day at or after the threshold with volume >= 1% of the busiest observed day; this does not prove uninterrupted trading · data provided by CoinGecko" },
    ]);
    expect(module.sources).toContain("coingecko");
  });

  it("says how long each launch kept trading", () => {
    const module = deployer(withHistories({ ...FADED, BRINE: "2026-10-18T00:00:00Z" }));
    const launches = module.payload["launches"] as { token: string; active?: string; current?: boolean }[];
    expect(launches.map(l => [l.token, l.active])).toEqual([
      ["MOSS", "last active 2026-01-09 · 1 day after launch"],
      ["TALLOW", "last active on launch day"],
      ["BRINE", "still trading"],
      [expect.any(String), undefined],
    ]);
    expect(launches.at(-1)?.current).toBe(true);
  });

  it("a launch read with its first days' shape carries a mini-chart (C35) linked to its pool; one without keeps only its text", () => {
    const module = deployer(
      withHistories({ ...FADED, BRINE: "2026-10-18T00:00:00Z" }, facts => {
        const moss = facts.launches.find(l => l.symbol === "MOSS");
        if (moss?.activity === null || moss?.activity === undefined) throw new Error("MOSS has a history");
        moss.activity.path = [[0, 1000], [1, 420]];
        moss.activity.pool = W.brine;
      }),
    );
    const launches = module.payload["launches"] as { token: string; chart?: Record<string, unknown> }[];
    const moss = launches.find(l => l.token === "MOSS");
    expect(moss?.chart).toEqual({
      window_days: 30,
      points: [[0, 1000], [1, 420]],
      peak_day: expect.any(Number),
      last_active_day: 1,
      pool_url: `https://www.geckoterminal.com/solana/pools/${W.brine}`,
      read_at: READ_AT,
    });
    expect(launches.find(l => l.token === "TALLOW")?.chart).toBeUndefined();
  });

  it("without histories, the payload is as before: no rows, no `active`, no CoinGecko", () => {
    const module = deployer(grainFacts());
    const profile = module.payload["profile"] as { k: string }[];
    expect(profile.some(r => /best peak|Still trading/.test(r.k))).toBe(false);
    expect((module.payload["launches"] as Record<string, unknown>[]).some(l => "active" in l)).toBe(false);
    expect(module.sources).not.toContain("coingecko");
  });
});
