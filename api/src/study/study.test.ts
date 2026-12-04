import { getBase58Decoder } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { launchSurvivalSchema, STUDY_MIN_TOLD } from "../contract/study.js";
import { launchOutcomes } from "../engine/launch-outcomes.js";
import { launchDays } from "../live/launch-market.js";
import { DISCRIMINATORS, PUMP_PROGRAM } from "../live/pump.js";
import type { LaunchFact } from "../domain/facts.js";
import { keepCreations, PUMP_MINT_AUTHORITY } from "./creations.js";
import { nextReadAt } from "./run.js";
import { fnv1a, sampled } from "./sample.js";
import { rate, summarize, weekOf, type StudyRow } from "./summarize.js";

/*
 * The survival study's pure parts (ADR 0038): which launches are followed, how a creation is read from
 * the mint authority's history, when a launch is read again, how its days are counted, and the picture.
 */

const MINT = "9XUCo1pTmpvPvLQgkUFnQ8E9ixkWj4uK3CS9DBWGpump";
const DAY = 86_400_000;

describe("the sample", () => {
  it("is a fixed function of the mint: the same mint is always in or always out", () => {
    expect(fnv1a(MINT)).toBe(fnv1a(MINT));
    expect(sampled(MINT, "pump.fun", { "pump.fun": 1000 })).toBe(true);
    expect(sampled(MINT, "pump.fun", { "pump.fun": 0 })).toBe(false);
    expect(sampled(MINT, "meteora-dbc", {})).toBe(true);
  });

  it("follows about the rate asked, whatever the mints look like", () => {
    const mints = Array.from({ length: 20_000 }, (_, i) => `${i.toString(36)}${"x".repeat(32)}pump`);
    const followed = mints.filter(m => sampled(m, "pump.fun", { "pump.fun": 25 })).length;
    expect(followed / mints.length).toBeGreaterThan(0.02);
    expect(followed / mints.length).toBeLessThan(0.03);
  });
});

describe("creations read from pump.fun's mint authority", () => {
  const data = (discriminator: string) => getBase58Decoder().decode(Uint8Array.from(Buffer.from(`${discriminator}00000000`, "hex")));
  const tx = (signature: string, instructions: unknown[]) => ({
    slot: 1,
    blockTime: 1_763_600_000,
    transaction: { signatures: [signature], message: { accountKeys: [{ pubkey: PUMP_MINT_AUTHORITY, signer: false, writable: false }], instructions } },
    meta: { err: null, fee: 5000 },
  });
  const accounts = (n: number) => Array.from({ length: n }, (_, i) => `acct${i}`);

  it("keeps each create and create_v2 with its mint, its signer and its curve; nothing else of the page", () => {
    const page = {
      data: [
        tx("sig1", [{ programId: PUMP_PROGRAM, accounts: ["MINTA", ...accounts(1), "CURVEA", ...accounts(2), "USERA", ...accounts(4)], data: data(DISCRIMINATORS.createV2) }]),
        tx("sig2", [{ programId: PUMP_PROGRAM, accounts: ["MINTB", ...accounts(1), "CURVEB", ...accounts(4), "USERB", ...accounts(3)], data: data(DISCRIMINATORS.create) }]),
        tx("sig3", [{ programId: PUMP_PROGRAM, accounts: accounts(9), data: data("0000000000000000") }]),
        { not: "a transaction" },
      ],
      paginationToken: "next",
    };
    expect(keepCreations(page)).toEqual({
      creations: [
        { mint: "MINTA", user: "USERA", curve: "CURVEA", signature: "sig1", at: 1_763_600_000 },
        { mint: "MINTB", user: "USERB", curve: "CURVEB", signature: "sig2", at: 1_763_600_000 },
      ],
      transactions: 4,
      paginationToken: "next",
    });
  });
});

describe("when a followed launch is read again", () => {
  const created = new Date("2026-11-20T15:30:00Z");

  it("after the UTC day following each milestone has begun, so that day's trading can count", () => {
    expect(nextReadAt(created, new Date("2026-11-21T10:00:00Z"))?.toISOString()).toBe("2026-11-22T06:00:00.000Z");
    expect(nextReadAt(created, new Date("2026-11-22T06:00:00Z"))?.toISOString()).toBe("2026-11-28T06:00:00.000Z");
    expect(nextReadAt(created, new Date("2026-11-28T06:00:00Z"))?.toISOString()).toBe("2026-12-21T06:00:00.000Z");
  });

  it("never again once its 30 days were read", () => {
    expect(nextReadAt(created, new Date("2026-12-21T06:00:00Z"))).toBeNull();
  });
});

describe("days counted from the creation (hourly candles)", () => {
  const created = "2026-11-20T15:30:00Z";
  const hour = (at: string, high: number, volume: number): [number, number, number, number, number, number] => [Date.parse(at) / 1000, high, high, high, high, volume];

  it("day N is the 24 hours from N × 24 h after the creation, not a calendar day", () => {
    const days = launchDays(created, [
      [hour("2026-11-20T15:00:00Z", 2, 100), hour("2026-11-21T14:00:00Z", 3, 50)],
      [hour("2026-11-21T16:00:00Z", 1, 10), hour("2026-12-25T00:00:00Z", 9, 9)],
    ]);
    const start = Date.parse(created) / 1000;
    expect(days).toEqual([
      { at: start, high: 3, volume: 150 },
      { at: start + 86_400, high: 1, volume: 10 },
    ]);
  });

  it("an active day N reads as still trading after N days, with the rule cases use", () => {
    const launch = (last: string | null): LaunchFact =>
      ({ created_at: created, activity: { last_active_at: last, active_days: 1, source: "coingecko", read_at: "2026-12-30T00:00:00Z" } }) as LaunchFact;
    const day1 = new Date(Date.parse(created) + DAY).toISOString().replace(".000", "");
    expect(launchOutcomes([launch(day1)], 1).faded).toHaveLength(0);
    expect(launchOutcomes([launch(created)], 1).faded).toHaveLength(1);
  });
});

describe("the picture", () => {
  const row = (i: number, over: Partial<StudyRow> = {}): StudyRow => ({
    mint: `m${i}`,
    launchpad: "pump.fun",
    cohort: "chain",
    createdAt: new Date(Date.UTC(2026, 10, 2) + i * 60_000),
    state: "history",
    readAt: new Date("2026-12-09T00:00:00Z"),
    peakUsd: String(1000 * (i + 1)),
    lastActiveAt: new Date(Date.UTC(2026, 10, 2) + i * 60_000 + (i % 10 === 0 ? 8 * DAY : 0)),
    activeDays: 1,
    trading: { d1: i % 10 === 0, d7: i % 10 === 0, d30: false },
    graduated: i % 50 === 0,
    earlier7d: i % 3 === 0 ? 0 : i % 3 === 1 ? 4 : 12,
    ...over,
  });
  const takenAt = new Date("2026-12-09T00:30:00Z");

  it("gives a share with its 95% interval only from 30 told on", () => {
    expect(rate(5, STUDY_MIN_TOLD - 1)).toEqual({ told: 29, count: 5, pct: null, low: null, high: null });
    expect(rate(50, 100)).toEqual({ told: 100, count: 50, pct: 50, low: 40.4, high: 59.6 });
  });

  it("counts every followed launch and, apart, those that traded; the curve only counts tokens old enough at their read", () => {
    const rows = [...Array.from({ length: 100 }, (_, i) => row(i)), row(100, { activeDays: 0, lastActiveAt: null, trading: { d1: false, d7: false, d30: false } })];
    const picture = launchSurvivalSchema.parse(summarize({ rows, hours: [{ launchpad: "pump.fun", hour: new Date(Date.UTC(2026, 10, 2)), launched: 4000 }], samplePermille: { "pump.fun": 25 }, activeVolumePct: 1, takenAt }));
    const pump = picture.launchpads[0];
    expect(pump?.launched).toBe(4000);
    expect(pump?.followed).toBe(101);
    expect(pump?.traded).toBe(100);
    expect(pump?.trading.d7).toMatchObject({ told: 101, count: 10 });
    expect(pump?.trading_traded.d7).toMatchObject({ told: 100, count: 10 });
    expect(pump?.curve[0]).toEqual({ day: 0, told: 100, count: 100 });
    expect(pump?.curve[8]).toEqual({ day: 8, told: 100, count: 10 });
    /* Read 2026-12-09: launches of 2026-11-02 are 37 days old, all told at day 30. */
    expect(pump?.curve[30]).toEqual({ day: 30, told: 100, count: 0 });
    /* Graduation is told for every listed token, traded or not: launches 0, 50 and 100. */
    expect(pump?.graduated).toMatchObject({ told: 101, count: 3 });
    expect(pump?.peak.median_usd).toBe("51000");
  });

  it("cuts pump.fun by how many tokens the creator launched in the 7 days before; a launch not counted is in no bucket", () => {
    const rows = [...Array.from({ length: 90 }, (_, i) => row(i)), row(90, { earlier7d: null })];
    const picture = summarize({ rows, hours: [], samplePermille: {}, activeVolumePct: 1, takenAt });
    expect(picture.deployers.map(d => [d.bucket, d.followed])).toEqual([
      ["0", 30],
      ["1-9", 30],
      ["10+", 30],
    ]);
  });

  it("weeks start on Monday", () => {
    expect(weekOf(new Date("2026-11-02T10:00:00Z"))).toBe("2026-11-02");
    expect(weekOf(new Date("2026-11-08T23:00:00Z"))).toBe("2026-11-02");
    expect(weekOf(new Date("2026-11-09T00:00:00Z"))).toBe("2026-11-09");
  });
});
