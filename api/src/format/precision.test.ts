import { expect, it } from "vitest";
import { sol, tokens, share, sharePrecise, shareValue } from "./index.js";

it("preserves signs and every lamport without binary floating point", () => {
  expect(sol(-1000000000n)).toBe("-1.00 SOL");
  expect(sol(1n)).toBe("0.000000001 SOL");
  expect(sol(-1n)).toBe("-0.000000001 SOL");
  expect(sol(14787198341n)).toBe("14.787198341 SOL");
});
it("keeps fractional tokens including a single base unit", () => {
  expect(tokens("1", 6)).toBe("0.000001");
  expect(tokens("1234567890", 6)).toBe("1,234.56789");
});
it("does not round a nonzero share to zero or a partial share to the whole", () => {
  expect(shareValue(1n, 1000000000000000n)).toBeGreaterThan(0);
  expect(share(1n, 1000000000000000n)).toBe("<0.1%");
  expect(sharePrecise(1n, 1000000000000000n)).toBe("<0.01%");
  expect(share(999999n, 1000000n)).toBe(">99.9%");
  expect(shareValue(200000001n, 1000000000n)).toBeGreaterThan(20);
});
