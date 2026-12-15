import { describe, expect, it } from "vitest";
import { loadConfig } from "../config.js";
import { grainFacts } from "../domain/fixtures/grain.js";
import { analyzeCase } from "../engine/analyze.js";
import { sellDuration } from "../format/index.js";
import { launchSales } from "./deployer.js";
import { presentCase } from "./index.js";

describe("public case regressions", () => {
  it("requires a paid CoinGecko key only when enabled, with the Pro endpoint", () => {
    const env = { DATA_MODE: "live", HELIUS_API_KEY: "test-helius", COINGECKO_API_KEY: "" };
    expect(loadConfig(env).live.coingecko).toBeNull();
    const enabled = { ...env, COINGECKO_ENABLED: "true" };
    expect(() => loadConfig(enabled)).toThrow(/COINGECKO_API_KEY/);
    const valid = { ...enabled, COINGECKO_API_KEY: "test-gecko" };
    expect(loadConfig(valid).live.coingecko).toEqual({ apiKey: "test-gecko", url: "https://pro-api.coingecko.com/api/v3/", rps: 8 });
    expect(() => loadConfig({ ...valid, COINGECKO_URL: "https://api.coingecko.com/api/v3/" })).toThrow(/Pro endpoint/);
  });

  it.each([
    ["holder_count", "812 unique token-account owners"],
    ["observed_holder_count", "812 observed token-account owners (partial)"],
  ] as const)("shows the same holder scope in both modules for %s", (field, label) => {
    const facts = structuredClone(grainFacts());
    facts.history_reads = [];
    facts.market = facts.market.filter(m => m.field !== "holder_count");
    facts.market.push({ field, value: "812", source: "helius-rpc", read_at: facts.cutoff });
    const { modules } = presentCase({ facts, analysis: analyzeCase(facts), view: null, saved: [] });
    expect(modules.holders.payload["holders"]).toBe(label);
    expect(modules.overview.payload["token"]).toContainEqual(expect.objectContaining({ k: "Holders", v: label }));
  });

  it("uses the CoinGecko estimate and active day in the current token rows", () => {
    const facts = structuredClone(grainFacts());
    facts.market.push(
      { field: "market_cap_usd", value: "88000", source: "coingecko", read_at: facts.cutoff },
      { field: "market_active_days", value: "5", at: "2026-03-13T00:00:00Z", source: "coingecko", read_at: facts.cutoff },
    );
    const { modules } = presentCase({ facts, analysis: analyzeCase(facts), view: null, saved: [] });
    expect(modules.overview.payload["token"]).toContainEqual(expect.objectContaining({ k: "Last active day", v: "2026-03-13" }));
    expect(modules.deployer.payload["launches"]).toContainEqual(expect.objectContaining({ current: true, active: "last active 2026-03-13", now: "$88K" }));
  });

  it("distinguishes sale timing from the time that observed sales reached the allocation size", () => {
    const created_at = "2026-12-01T00:00:00Z";
    const at = (seconds: number) => new Date(Date.parse(created_at) + seconds * 1000).toISOString();
    const dev_sells = [
      { at: at(120), raw: "30", signature: "later" },
      { at: at(5), raw: "50", signature: "first" },
      { at: at(65), raw: "50", signature: "second" },
    ];
    expect(launchSales({ created_at, dev_bought_raw: "100", dev_sells })).toContain(
      "launch to first sale: 5 s · first to last observed sale: about 1.9 min · launch to allocation-sized sales: about 1 min",
    );
    expect(launchSales({ created_at, dev_bought_raw: "200", dev_sells })).not.toContain("allocation-sized sales:");
    expect(sellDuration(created_at, at(0))).toBe("within the same recorded second");
    expect(sellDuration(created_at, at(3600))).toBe("1 h");
    expect(sellDuration(created_at, at(86400))).toBe("1 d");
    expect(sellDuration(created_at, "unknown")).toBe("time unknown");
  });
});
