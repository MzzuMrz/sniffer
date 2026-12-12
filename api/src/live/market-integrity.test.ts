import { expect, it } from "vitest";
import { candleSchema } from "../providers/coingecko.js";
import { historyOf, launchDays } from "./launch-market.js";

it("rejects negative prices, impossible OHLC, fractional times and nonfinite volumes", () => {
  for (const row of [[1, -1, 2, 0, 1, 1], [1, 3, 2, 0, 1, 1], [1, 1, 2, 1.5, 1, 1], [1.5, 1, 2, 0, 1, 1], [1, 1, 2, 0, 1, Infinity]]) {
    expect(candleSchema.safeParse(row).success, JSON.stringify(row)).toBe(false);
  }
});
it("does not turn a zero-volume carried-forward price into an observed peak", () => {
  const result = historyOf({ mint: "test", created_at: "2026-01-01T00:00:00Z", supply: { raw: 100n, decimals: 0 }, pools: [] },
    [{ at: 1767225600, high: 1000, volume: 0 }, { at: 1767312000, high: 2, volume: 10 }], [], 1, { source: "coingecko", read_at: "2026-02-01T00:00:00Z" });
  expect(result.path).toHaveLength(1);
  expect(result.peak).toEqual({ value: "200", at: "2026-01-02T00:00:00Z" });
});
it("excludes prelaunch hours instead of adding them to day zero", () => {
  const created = "2026-01-01T10:30:00Z", start = Date.parse(created) / 1000;
  expect(launchDays(created, [[[start - 7200, 1, 999, 1, 1, 1000], [start - 1800, 1, 2, 1, 1, 10]]])).toEqual([{ at: start, high: 2, volume: 10 }]);
});
