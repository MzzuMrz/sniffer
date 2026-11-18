/* The case in short, derived from the modules (lib/signals.js): only what has a known meaning becomes
   a line, nothing is scored, a third-party score is never a signal, and a module that failed leaves a
   line about what could not be checked. */
import { describe, expect, it } from "vitest";
import { api } from "../src/contract.js";
import { deriveSignals, SIGNAL_MODULES } from "../src/lib/signals.js";

const payloadsOf = async () => Object.fromEntries(await Promise.all(SIGNAL_MODULES.map(async m => [m, (await api.getModule(api.DEMO_CASE, m)).data])));
const ready = Object.fromEntries(SIGNAL_MODULES.map(m => [m, "ready"]));

describe("signals derived from the modules", () => {
  it("case 0142: the linked group and the concentration look off, the authorities look fine, off-chain deals cannot be checked", async () => {
    const s = deriveSignals(await payloadsOf(), ready);
    const titles = kind => s.items.filter(i => i.kind === kind).map(i => i.title);
    expect(titles("off")).toEqual(["Linked wallets hold 18.4% of the supply", "Holder concentration: 34.6% in the top 10"]);
    expect(titles("ok")).toEqual(expect.arrayContaining(["Mint authority: Revoked", "Freeze authority: Revoked", "Metadata: Immutable"]));
    /* A check that needs context is never "fine": security marks it [~], and so does the summary. */
    expect(titles("ctx")).toEqual(["Liquidity: $96.3K, LP burned"]);
    expect(titles("ok")).not.toContain("Liquidity: $96.3K, LP burned");
    expect(titles("na")).toContain("Off-chain allocations: Not verifiable");
    expect(s.counts).toEqual({ off: 2, ctx: 1, ok: titles("ok").length, na: titles("na").length });
    expect(s.complete).toBe(true);
    /* Off first, then fine, then unchecked. */
    expect(s.items.map(i => i.kind)).toEqual([...s.items.map(i => i.kind)].sort((a, b) => ["off", "ctx", "ok", "na"].indexOf(a) - ["off", "ctx", "ok", "na"].indexOf(b)));
  });

  it("a provider's score is never a signal; it stays in Token security with its source", async () => {
    const s = deriveSignals(await payloadsOf(), ready);
    expect(JSON.stringify(s.items)).not.toMatch(/score|82 \/ 100/i);
  });

  it("every line carries its evidence level where it has one, and its module to go deeper", async () => {
    const s = deriveSignals(await payloadsOf(), ready);
    const group = s.items.find(i => i.id.startsWith("group-"));
    expect(group).toMatchObject({ level: "fact", module: "holders" });
    expect(group.ev.length).toBeGreaterThan(0);
    expect(group.why).toContain("A common funder does not prove a common owner.");
    for (const item of s.items) expect(item.module).toBeTruthy();
  });

  it("keeps the case's findings with their level, never sorted into off or fine", async () => {
    const s = deriveSignals(await payloadsOf(), ready);
    expect(s.findings.map(f => f.level)).toEqual(["fact", "fact", "fact", "indication", "indication", "hypothesis", "hypothesis"]);
  });

  it("a group under a tenth of the supply is not a line", () => {
    const holders = { supply: [{ cls: "clu", pct: 9.9, label: "cluster A (2 wallets)" }], links: [] };
    expect(deriveSignals({ holders }, ready).items).toEqual([]);
  });

  it("a module still building leaves it incomplete; one that failed says what could not be checked", () => {
    expect(deriveSignals({}, { ...ready, holders: "building" }).complete).toBe(false);
    const failed = deriveSignals({}, { ...ready, security: "failed" });
    expect(failed.items).toEqual([expect.objectContaining({ kind: "na", module: "security", title: "The token's security checks could not be read this time" })]);
  });
});
