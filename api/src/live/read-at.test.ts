import { describe, expect, it } from "vitest";
import { grainFacts } from "../domain/fixtures/grain.js";
import { oldestRead } from "./live-source.js";

/* Hardening A7: a module's read_at is when its data was read (the oldest read behind it), not when the case was built. */
describe("a module's read time", () => {
  it("is the oldest read_at among its facts, a cached read included", () => {
    const facts = structuredClone(grainFacts());
    const cached = "2026-10-19T14:07:00Z";
    const first = facts.holdings[0];
    if (first === undefined) throw new Error("no holdings");
    first.read_at = cached;
    expect(oldestRead(facts)?.toISOString()).toBe("2026-10-19T14:07:00.000Z");
    expect(oldestRead({ nothing: [] })).toBeUndefined();
  });
});
