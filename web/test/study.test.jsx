/* The launch survival study (ADR 0038, C34) and the deployer's sparks (C35): the page reads the picture,
   says "too few" below 30 told, opens the tokens behind a figure with their pool and case, and a launch
   with its market history draws its first 30 days. */
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { curveRuns, rateText, sparkColumns, sparkLabel, stepPath, usdShort, permalink } from "../src/lib/survival.js";

const calls = vi.hoisted(() => []);
const MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const POOL = "https://www.geckoterminal.com/solana/pools/7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";

const rate = (count, told) => (told < 30 ? { told, count, pct: null, low: null, high: null } : { told, count, pct: Math.round((count / told) * 1000) / 10, low: 9.1, high: 16.4 });
const curve = (told, still) => Array.from({ length: 31 }, (_, day) => ({ day, told: day > 20 ? 10 : told, count: day === 0 ? told : still }));
const pad = (id, label, cohort, told) => ({
  id, label, cohort, launched: cohort === "chain" ? 48000 : null, followed: told + 20, listed: told + 10, traded: told,
  graduated: rate(3, told + 10), trading: { d1: rate(30, told + 20), d7: rate(15, told + 20), d30: rate(0, 10) },
  trading_traded: { d1: rate(30, told), d7: rate(15, told), d30: rate(0, 10) },
  curve: curve(told, 15), peak: { median_usd: "2893", p90_usd: "41000", over_100k: rate(1, told) },
  sample_permille: cohort === "chain" ? 25 : 1000, cohort_from: "2026-11-01T00:03:00Z", cohort_to: "2026-11-20T23:58:00Z",
  read_from: "2026-11-03T06:00:00Z", read_to: "2026-12-03T06:00:00Z", source: "coingecko", launched_source: cohort === "chain" ? "helius-history" : null
});
const PICTURE = {
  taken_at: "2026-12-03T07:00:00Z",
  method: { version: "1", active_volume_pct: 1, days: [1, 7, 30], lookback_days: 7, min_told: 30 },
  launchpads: [pad("pump.fun", "pump.fun", "chain", 120), pad("meteora-dbc", "Meteora DBC", "listed", 12)],
  deployers: [{ bucket: "0", followed: 60, trading: { d1: rate(20, 60), d7: rate(9, 60), d30: rate(0, 5) } },
    { bucket: "1-9", followed: 40, trading: { d1: rate(10, 40), d7: rate(4, 40), d30: rate(0, 4) } },
    { bucket: "10+", followed: 20, trading: { d1: rate(2, 20), d7: rate(1, 20), d30: rate(0, 2) } }],
  weeks: [],
  attribution: { text: "Powered by CoinGecko", url: "https://www.coingecko.com/en/api" }
};
const TOKEN = {
  mint: MINT, name: "Grain of truth", symbol: "GRT", launchpad: "pump.fun", created_at: "2026-11-02T10:00:00Z", creator: "FQbvcke7yA7NKitW4eUHBmNGR2RHiU7jVsEHJakq5Lzo",
  earlier_launches_7d: 0, state: "history", peak_usd: "41000", peak_at: "2026-11-02T10:00:00Z", last_active_at: "2026-11-12T10:00:00Z",
  trading: { d1: true, d7: true, d30: false }, graduated: false, path: [[0, 1000], [1, 400], [10, 50]], pool_url: POOL, case_id: "1042",
  source: "coingecko", read_at: "2026-12-02T06:00:00Z"
};

vi.mock("../src/contract.js", async importOriginal => {
  const real = await importOriginal();
  return {
    ...real,
    api: {
      ...real.api,
      async getLaunchSurvival(at) {
        calls.push(["picture", at]);
        if (at === "2026-01-01") return { ok: false, data: null, error: { code: "not_found", message: "The survival study has no picture of 2026-01-01." }, meta: { route: "GET /launch-survival" } };
        return { ok: true, data: PICTURE, error: null, meta: { route: "GET /launch-survival", read_at: PICTURE.taken_at, sources: ["coingecko"] } };
      },
      async listStudyTokens(filter) {
        calls.push(["tokens", filter]);
        return { ok: true, data: { items: [TOKEN], next_cursor: null }, error: null, meta: { route: "GET /launch-survival/tokens" } };
      }
    }
  };
});

const { StudyPage } = await import("../src/views/Study.jsx");
const { Deployer } = await import("../src/views/Deployer.jsx");

describe("the survival geometry", () => {
  it("draws a column per day with trades, as tall as its share of the peak; a day without trades draws nothing", () => {
    expect(sparkColumns([[0, 1000], [3, 500], [31, 900]], { height: 20, pitch: 5, gap: 2 })).toEqual([
      { day: 0, permille: 1000, x: 0, y: 0, w: 3, h: 20 },
      { day: 3, permille: 500, x: 15, y: 10, w: 3, h: 10 }
    ]);
  });

  it("names the spark for a screen reader", () => {
    expect(sparkLabel({ window_days: 30, points: [[0, 1000], [5, 339]], peak_day: 0, last_active_day: 5 })).toBe("First 30 days: trades on 2 days, peak on day 0, last active on day 5");
    expect(sparkLabel({ window_days: 30, points: [], peak_day: null, last_active_day: null })).toBe("First 30 days: trades on 0 days, no day of real trading");
  });

  it("breaks the curve where fewer than 30 tokens were old enough", () => {
    const runs = curveRuns([{ day: 0, told: 40, count: 40 }, { day: 1, told: 40, count: 10 }, { day: 2, told: 29, count: 5 }, { day: 3, told: 31, count: 3 }]);
    expect(runs.map(r => r.map(p => p.day))).toEqual([[0, 1], [3]]);
    expect(stepPath(runs, { width: 30, height: 10 })).toBe("M0.0 0.0 L1.0 0.0 L1.0 7.5 L2.0 7.5 M3.0 9.0 L4.0 9.0");
  });

  it("writes shares, money and the permalink", () => {
    expect(rateText({ told: 100, count: 50, pct: 50, low: 40.4, high: 59.6 })).toBe("50% (40.4–59.6%)");
    expect(rateText({ told: 12, count: 3, pct: null, low: null, high: null })).toBe("too few (12)");
    expect([usdShort("950"), usdShort("2893"), usdShort("41000"), usdShort("1250000"), usdShort(null)]).toEqual(["$950", "$2.9K", "$41K", "$1.3M", "—"]);
    expect(permalink("2026-12-03T07:00:00Z", "https://sniffer.example/launchpads#lp-pump.fun")).toBe("https://sniffer.example/launchpads?at=2026-12-03#lp-pump.fun");
  });
});

describe("the study page", () => {
  it("leads with pump.fun's day-7 share, its interval and sources, and says too few below 30", async () => {
    const { container } = render(<StudyPage />);
    await screen.findByRole("heading", { name: "by launchpad" });
    expect(container.querySelector(".study-hero-n").textContent).toBe("12.5%");
    expect(screen.getByText(/of pump.fun tokens that traded at all had qualifying volume on or after day 7/)).toBeTruthy();
    expect(screen.getByText(/a 2.5% sample of 48,000 counted on chain/)).toBeTruthy();
    expect(screen.getAllByRole("link", { name: "Powered by CoinGecko" }).length).toBeGreaterThan(0);
    const meteora = screen.getByRole("row", { name: /Meteora DBC/ });
    expect(within(meteora).getAllByText(/too few/).length).toBeGreaterThan(0);
    /* Every followed launch: the headline changes base. */
    fireEvent.click(screen.getByRole("button", { name: "every followed launch" }));
    expect(screen.getByText(/of pump.fun launches followed had qualifying volume/)).toBeTruthy();
  });

  it("a share opens its tokens, each with its pool on GeckoTerminal, its case and its spark", async () => {
    render(<StudyPage />);
    const pump = await screen.findByRole("row", { name: /pump\.fun/ });
    fireEvent.click(within(pump).getByRole("button", { name: /pump.fun qualifying volume on or after day 7/ }));
    await waitFor(() => expect(calls).toContainEqual(["tokens", { launchpad: "pump.fun", outcome: "d7", limit: 20 }]));
    const list = await screen.findByRole("heading", { name: "the tokens" });
    const section = list.closest("section");
    expect(within(section).getByText("$GRT")).toBeTruthy();
    expect(within(section).getByRole("link", { name: "pool ↗" }).getAttribute("href")).toBe(POOL);
    expect(within(section).getByRole("link", { name: "open case" }).getAttribute("href")).toBe("./?case=1042");
    expect(within(section).getByRole("img", { name: /First 30 days: trades on 3 days, peak on day 0, last active on day 10/ })).toBeTruthy();
    expect(within(section).getByText("qualifying volume on or after day 7")).toBeTruthy();
    expect(within(section).getByRole("link", { name: "On-chain data provided by GeckoTerminal" })).toBeTruthy();
  });

  it("a day with no picture says so", async () => {
    window.history.pushState(null, "", "/launchpads?at=2026-01-01");
    render(<StudyPage />);
    expect(await screen.findByText("The survival study has no picture of 2026-01-01.")).toBeTruthy();
    expect(screen.getByRole("link", { name: /see the real historical run/i }).getAttribute("href")).toBe("./#proof");
    window.history.pushState(null, "", "/");
  });
});

describe("the deployer's launches", () => {
  const base = { address: "7xKX…gAsU", profile: [{ k: "Tokens created", v: "3" }], pattern: { text: "Two launches in a week.", level: "indication" }, attribution: "", connections: [] };
  const launch = (token, chart) => ({ token, created: "2026-11-02", peak: "$41K", now: "$1.2K", active: "last active 2026-11-12 · 10 days after launch", dev: "sold", by: "", ...(chart ? { chart } : {}) });

  it("draws the first 30 days of each launch whose market history was read, with its pool", () => {
    const chart = { window_days: 30, points: [[0, 1000], [1, 400], [10, 50]], peak_day: 0, last_active_day: 10, pool_url: POOL, read_at: "2026-12-02T06:00:00Z" };
    render(<Deployer d={{ ...base, launches: [launch("$GRT", chart), launch("$OLD"), { ...launch("$THIS", chart), current: true }] }} />);
    expect(screen.getByText("Earlier launches · first 30 days")).toBeTruthy();
    expect(screen.getByRole("img", { name: /First 30 days: trades on 3 days/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "$GRT pool on GeckoTerminal" }).getAttribute("href")).toBe(POOL);
    expect(screen.queryByText("$THIS")).toBeNull();
    expect(screen.getByText("$OLD")).toBeTruthy();
    expect(screen.getAllByText("now", { exact: false })).toHaveLength(2);
  });

  it("shows observed sales for launches without charts and handles rounded times in legacy builds", () => {
    render(<Deployer d={{ ...base, launches: [{ ...launch("$OLD"), dev: "sold 100% over 0 h" }] }} />);
    expect(screen.queryByText("Earlier launches · first 30 days")).toBeNull();
    expect(screen.getByText(/timing unavailable at the recorded precision/)).toBeTruthy();
  });
});
