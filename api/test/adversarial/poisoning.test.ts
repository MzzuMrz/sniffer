import { describe, expect, it } from "vitest";
import type { CaseFacts } from "../../src/domain/facts.js";
import { grainFacts, W } from "../../src/domain/fixtures/grain.js";
import { analyzeCase } from "../../src/engine/analyze.js";
import { distinctShorts, short } from "../../src/format/index.js";
import { presentCase } from "../../src/presenters/index.js";

/*
 * Address poisoning on the holder map (labels harness, hardening-3): a vanity address made to share
 * the first and last four characters of a real wallet. Keyed by the 4…4 form, the two wallets were
 * one node: the second silently took the first one's place and links. Found in 5 of the 10 labeled
 * phase-3 tokens.
 */

/** W.w2 with four middle characters changed: same 4…4 form, another wallet. */
const POISON = `${W.w2.slice(0, 10)}ZZZZ${W.w2.slice(14)}`;

type Node = { label: string };
type MapLink = { from: string; to: string };

/** Whether a node key `head…tail` can only be this address's. */
const namesAddress = (key: string, address: string): boolean => {
  const [head = "", tail = ""] = key.split("…");
  return head !== "" && address.startsWith(head) && address.endsWith(tail);
};

function holdersOf(facts: CaseFacts) {
  const payload = presentCase({ facts, analysis: analyzeCase(facts), view: null, saved: [] }).modules.holders.payload;
  return { nodes: payload["nodes"] as Record<string, Node>, links: payload["links"] as MapLink[] };
}

describe("two wallets with the same short form", () => {
  it("the forms grow only where they collide, until they differ", () => {
    expect(short(POISON)).toBe(short(W.w2));
    const named = distinctShorts([W.w2, POISON, W.w3]);
    expect(named(W.w2)).not.toBe(named(POISON));
    expect(named(W.w3)).toBe(short(W.w3));
    expect(named(W.w2).length).toBeGreaterThan(short(W.w2).length);
  });

  it("are two nodes on the map, and every link points to a node of its own wallet", () => {
    const plain = holdersOf(structuredClone(grainFacts()));
    const facts = structuredClone(grainFacts());
    facts.holdings.push({ owner: POISON, raw: "30000000000000", source: "solana-rpc", read_at: "2026-10-19T14:22:00Z" });
    const poisoned = holdersOf(facts);
    expect(Object.keys(poisoned.nodes)).toHaveLength(Object.keys(plain.nodes).length + 1);
    const keys = Object.keys(poisoned.nodes);
    const keyOfW2 = keys.find(k => namesAddress(k, W.w2) && !namesAddress(k, POISON));
    const keyOfPoison = keys.find(k => namesAddress(k, POISON) && !namesAddress(k, W.w2));
    expect(keyOfW2).toBeDefined();
    expect(keyOfPoison).toBeDefined();
    /* w2's links stay on w2: as many as without the poisoning wallet, none moved to it. */
    const touching = (links: MapLink[], key: string | undefined) => links.filter(l => l.from === key || l.to === key).length;
    expect(touching(poisoned.links, keyOfW2)).toBe(touching(plain.links, short(W.w2)));
    expect(touching(poisoned.links, keyOfPoison)).toBe(0);
    for (const link of poisoned.links) {
      expect(poisoned.nodes[link.from], link.from).toBeDefined();
      expect(poisoned.nodes[link.to], link.to).toBeDefined();
    }
  });
});
