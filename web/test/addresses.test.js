/* The case's address book: joined across modules without ever pointing a form at the wrong wallet, and
   found in any text, the longest form first. */
import { describe, expect, it } from "vitest";
import { joinBooks, splitWallets } from "../src/lib/addresses.js";

describe("the address book", () => {
  it("joins the modules' books; a form two modules give two addresses becomes unknown", () => {
    const one = joinBooks({}, { "5Lf1…a9F3": "5Lf1full", "D3a9…7e2c": "D3a9full" });
    const two = joinBooks(one, { "5Lf1…a9F3": "5Lf1full", "D3a9…7e2c": "D3a9other" });
    expect(two).toEqual({ "5Lf1…a9F3": "5Lf1full", "D3a9…7e2c": null });
    expect(joinBooks(two, { "5Lf1…a9F3": "5Lf1full" })).toBe(two);
    expect(splitWallets("D3a9…7e2c sold", two)).toEqual(["D3a9…7e2c sold"]);
  });

  it("finds every wallet in a text, a longer form before the short one it starts with", () => {
    const book = { "3a7F…91c2": "real", "3a7FK…291c2": "real-long", "9cTe…4b7W": "subject" };
    expect(splitWallets("3a7F…91c2 -> 9cTe…4b7W, then 3a7FK…291c2.", book)).toEqual([
      { short: "3a7F…91c2", full: "real" }, " -> ", { short: "9cTe…4b7W", full: "subject" }, ", then ", { short: "3a7FK…291c2", full: "real-long" }, ".",
    ]);
    expect(splitWallets("no wallets here", book)).toEqual(["no wallets here"]);
  });
});
