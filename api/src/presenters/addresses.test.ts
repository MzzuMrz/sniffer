import { describe, expect, it } from "vitest";
import { addressBook } from "./addresses.js";

const REAL = "3a7FKYa3xgmdgQWwwfLEErELL5bFYDyjnKNACBZ291c2";
const FAKE = "3a7FzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzZ91c2";
const OTHER = "9cTe4Top8vDHtcorBuEUktUTy69mxSjV9JoBPr4E4b7W";
const SIGNATURE = "5mHr".padEnd(84, "x") + "u2Qe";

describe("C01, a payload's address book", () => {
  it("lists every short form the payload shows, with its whole address, in the order it shows them", () => {
    const facts = { wallets: [{ address: OTHER }, { address: REAL }], transactions: [{ signature: SIGNATURE }] };
    const book = addressBook(facts, { title: "3a7F…91c2 -> 9cTe…4b7W", ref: "5mHr…u2Qe" });
    expect(book).toEqual({ "3a7F…91c2": REAL, "9cTe…4b7W": OTHER });
    expect(Object.keys(book ?? {})).toEqual(["3a7F…91c2", "9cTe…4b7W"]);
  });

  it("never lists a form two addresses share: a poisoning address and its target only by their longer forms", () => {
    const facts = { wallets: [{ address: REAL }, { address: FAKE }] };
    const book = addressBook(facts, { text: "3a7F…91c2 sent to 3a7FK…291c2, then 3a7Fz…Z91c2" });
    expect(book).toEqual({ "3a7FK…291c2": REAL, "3a7Fz…Z91c2": FAKE });
  });

  it("is absent when the payload shows no address", () => {
    expect(addressBook({ wallets: [{ address: REAL }] }, { text: "nothing here" })).toBeUndefined();
  });
});
