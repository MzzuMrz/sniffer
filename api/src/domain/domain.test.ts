import { describe, expect, it } from "vitest";
import { caseFactsSchema } from "./facts.js";
import { grainFacts, GRAIN_MINT, GRAIN_PRIOR_ALIASES, SIG, W } from "./fixtures/grain.js";
import { addressSchema, instantSchema, rawSchema, signatureSchema } from "./primitives.js";

/** Every string under a value that looks like an ISO instant. */
function instants(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}T/.test(value)) out.push(value);
  else if (Array.isArray(value)) value.forEach(v => instants(v, out));
  else if (typeof value === "object" && value !== null) Object.values(value).forEach(v => instants(v, out));
  return out;
}

describe("domain primitives", () => {
  it("reject truncated addresses, short signatures, zone-less dates and numbers as amounts", () => {
    expect(addressSchema.safeParse("D3a9…7e2c").success).toBe(false);
    expect(addressSchema.safeParse(W.deployer).success).toBe(true);
    expect(signatureSchema.safeParse("2pXa…kW7c").success).toBe(false);
    expect(signatureSchema.safeParse(SIG.E01).success).toBe(true);
    expect(signatureSchema.safeParse(W.deployer).success).toBe(false);
    expect(instantSchema.safeParse("2026-03-12 17:05").success).toBe(false);
    expect(instantSchema.safeParse("2026-03-12T17:05:20").success).toBe(false);
    expect(instantSchema.safeParse("2026-03-12T17:05:20Z").success).toBe(true);
    expect(rawSchema.safeParse(1000).success).toBe(false);
    expect(rawSchema.safeParse("18.5").success).toBe(false);
  });
});

describe("GRAIN facts", () => {
  const facts = grainFacts();

  it("validate against the strict schema, with the data.js mint as the one declared exception", () => {
    expect(addressSchema.safeParse(GRAIN_MINT).success).toBe(false);
    expect(caseFactsSchema.safeParse(facts).success).toBe(false);
    expect(facts.token.mint).toBe(GRAIN_MINT);
  });

  it("date nothing after the cutoff", () => {
    expect(instants(facts).filter(at => at > facts.cutoff)).toEqual([]);
  });

  it("keep the short forms data.js shows", () => {
    const short = (s: string) => `${s.slice(0, 4)}…${s.slice(-4)}`;
    expect(short(W.deployer)).toBe("D3a9…7e2c");
    expect(short(W.funder)).toBe("5Lf1…a9F3");
    expect(short(SIG.E01)).toBe("2pXa…kW7c");
    expect(short(SIG.E16)).toBe("2kVm…q4Rd");
  });

  it("carry the aliases data.js already gave, once each", () => {
    expect(GRAIN_PRIOR_ALIASES.map(a => a.alias)).toEqual([
      ...Array.from({ length: 16 }, (_, i) => `E-${String(i + 1).padStart(2, "0")}`),
      "S-01",
      "S-02",
    ]);
    expect(new Set(GRAIN_PRIOR_ALIASES.map(a => a.key)).size).toBe(GRAIN_PRIOR_ALIASES.length);
  });

  it("order slots like time", () => {
    const sorted = [...facts.transactions].sort((a, b) => a.at.localeCompare(b.at)).map(t => t.slot);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
  });
});
