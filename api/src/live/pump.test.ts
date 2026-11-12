import { describe, expect, it } from "vitest";
import { pumpAddresses } from "./pump.js";

/* PDAs of the two coins inspected in docs/backend/research/onchain-primitives.md ("Inspección en vivo"). */
describe("pump.fun addresses", () => {
  it("derives the curve, the canonical pool, the LP mint and the Metaplex PDA of a legacy coin", async () => {
    const a = await pumpAddresses("7LSsEoJGhLeZzGvDofTdNg7M3JttxQqGWNLo6vWMpump");
    expect(a.bondingCurve).toBe("3MUkKMbuornHohtAtzrToSzqkj1gEEhQqYVz8sZnmQg1");
    expect(a.pool).toBe("GseMAnNDvntR5uFePZ51yZBXzNSn7GdFPkfHwfr6d77J");
    expect(a.lpMint).toBe("6dpnPD6UWDw5hbJEuPQwnCCMba1JYwHANKuL6GQ6otAH");
    expect(a.metadata).toBe("DmwqzAppxfZoXLB3CXRxMxMWTkG2DSWeMfup9JBg7Kzx");
  });

  it("derives the curve, the pool and the LP mint of a create_v2 coin", async () => {
    const a = await pumpAddresses("3tM2sPnYv5RytAUZHShFHzc9gUcSSDtfEemLWnhSpump");
    expect(a.bondingCurve).toBe("8DWZs2rHCiNa2JX5nnHbd87k6v5HD8MRh8iPPhqURMy4");
    expect(a.pool).toBe("HePvL3uwEmmgPB7U3VRYNDMC6jsBf8FpQXkC919tMYN5");
    expect(a.lpMint).toBe("6yWW1LeuqqaohB7xvZQmPE6ryKMUMkBsbvHeGwkJnzJv");
  });
});

describe("pump.fun pools quoted in another token", () => {
  it("derives a different canonical pool when the quote mint is not SOL", async () => {
    const sol = await pumpAddresses("77HqxiDCgYfXUsDXDD6YVefPhTTz1Z2n8jX4gTxipump");
    const quoted = await pumpAddresses("77HqxiDCgYfXUsDXDD6YVefPhTTz1Z2n8jX4gTxipump", "4CxjZyMNoF1p6eXHXHv1TWpS2X47CuUmLwtGe18spump");
    /* The pool DexScreener lists for this coin (seen live, 2026-11-12), quoted in another pump coin. */
    expect(quoted.pool).toBe("GeQmNaXBb86uLLQr3EAEwoukxVqSh4qTm3uXvb3G7Mne");
    expect(sol.pool).not.toBe(quoted.pool);
    expect(quoted.bondingCurve).toBe(sol.bondingCurve);
  });
});
