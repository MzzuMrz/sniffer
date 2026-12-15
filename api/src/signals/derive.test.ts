import { describe, expect, it } from "vitest";
import { signalsDataSchema } from "../contract/index.js";
import { presentDemoCase } from "../demo/demo-case.js";
import { GRAIN_MINT } from "../domain/fixtures/grain.js";
import { violations } from "../text/policy.js";
import { answerOf, MAX_SIGNALS, type Signal } from "./derive.js";

/*
 * The case in short (C26, ADR 0029) from the engine's analysis of case 0142: every line is a rule over
 * the analysis, worded by a fixed title and the engine's own sentence; nothing is a score; a third
 * party's score never becomes a line; hypotheses stay in the summary; the order is stable.
 */

const ALL_READY = { overview: "ready", holders: "ready", security: "ready", deployer: "ready", funding: "ready", social: "partial", summary: "ready", watchlists: "ready", cases: "ready" } as const;
const lines = (): Signal[] => presentDemoCase(GRAIN_MINT).modules.summary.signals;

describe("signals of case 0142", () => {
  it("are computed with the summary only", () => {
    const presented = presentDemoCase(GRAIN_MINT);
    for (const [module, m] of Object.entries(presented.modules)) expect(m.signals.length > 0, module).toBe(module === "summary");
  });

  it("say what looks off, fine and unchecked, each off line with its level and evidence", () => {
    const answer = answerOf(lines(), ALL_READY);
    const by = (kind: string) => answer.items.filter(i => i.kind === kind);
    expect(by("off").map(i => i.title)).toEqual(
      expect.arrayContaining([
        "One wallet funded the creator and early buyers",
        "Linked wallets hold 18.4% of the supply",
        "Value moved back from the creator to its funder",
        "The creator's earlier launches show a pattern",
        "The linked account promoted earlier launches under other names",
        "A few wallets hold a large share of the supply",
      ]),
    );
    expect(by("ok").map(i => i.title)).toEqual(["The mint authority is revoked", "The freeze authority is revoked", "The onchain metadata is immutable", "The observed migration LP tokens were burned"]);
    expect(by("na").map(i => i.title)).toEqual(expect.arrayContaining(["Deals made off-chain"]));
    for (const line of by("off")) {
      expect(["fact", "indication"], line.title).toContain(line.level);
      /* Evidence, or a check of the token's own accounts (concentration reads the holder list, not a transaction). */
      expect(line.ev.length > 0 || line.module === "security", line.title).toBe(true);
    }
    /* As strong as its weakest link: the engine reads two of the group's token transfers as indications. */
    expect(answer.items.find(i => i.title.startsWith("Linked wallets"))).toMatchObject({ level: "indication", module: "holders" });
    expect(answer.items.find(i => i.title.startsWith("The creator's earlier"))).toMatchObject({ level: "indication", module: "deployer" });
    expect(signalsDataSchema.safeParse(answer).success).toBe(true);
  });

  it("never turn a third party's score, or a hypothesis, into a line", () => {
    const text = JSON.stringify(answerOf(lines(), ALL_READY));
    expect(text).not.toMatch(/score|82 \/ 100/i);
    expect(lines().some(l => l.level === "hypothesis" || l.level === "weak")).toBe(false);
  });

  it("are worded within the language policy, the gist included", () => {
    const answer = answerOf(lines(), ALL_READY);
    for (const text of [answer.gist, ...answer.items.flatMap(i => [i.title, i.why])]) expect(violations(text), text).toEqual([]);
    expect(answer.gist).toBe("One wallet funded the creator and early buyers, linked wallets hold 18.4% of the supply, and value moved back from the creator to its funder.");
  });

  it("come in a stable order: off, ok, na; the same answer on every read", () => {
    const a = answerOf(lines(), ALL_READY);
    const b = answerOf([...lines()].reverse(), ALL_READY);
    expect(b).toEqual(a);
    const kinds = a.items.map(i => i.kind);
    expect(kinds).toEqual([...kinds].sort((x, y) => ["off", "ok", "na"].indexOf(x) - ["off", "ok", "na"].indexOf(y)));
    expect(a.counts).toEqual({ off: kinds.filter(k => k === "off").length + 0, ok: 4, na: a.counts.na });
  });
});

describe("the answer around the lines", () => {
  it("while a module is on its way: incomplete, and the gist says it is still reading", () => {
    const answer = answerOf([], { ...ALL_READY, summary: "building", holders: "building" });
    expect(answer).toMatchObject({ complete: false, items: [], counts: { off: 0, ok: 0, na: 0 } });
    expect(answer.gist).toBe("Still reading this token. What we found so far: nothing yet, its modules open as they finish.");
  });

  it("a module that failed is a line about what could not be checked, never left out", () => {
    const answer = answerOf(lines(), { ...ALL_READY, funding: "failed" });
    expect(answer.items.find(i => i.id === "failed-funding")).toMatchObject({ kind: "na", title: "We couldn't read where the money came from this time", module: "funding" });
  });

  it("nothing off: says so, never 'safe'", () => {
    const fine = lines().filter(l => l.kind !== "off");
    expect(answerOf(fine, ALL_READY).gist).toBe("Nothing stood out in what we could read. Here is what we checked.");
  });

  it("at most 15 lines; the rest is counted", () => {
    const many = Array.from({ length: 20 }, (_, i): Signal => ({ id: `x-${String(i).padStart(2, "0")}`, kind: "na", title: "Deals made off-chain", why: "", level: null, ev: [], module: "summary", priority: i }));
    const answer = answerOf(many, ALL_READY);
    expect(answer.items).toHaveLength(MAX_SIGNALS);
    expect(answer.more).toBe(5);
    expect(answer.counts.na).toBe(20);
  });
});

describe("the launch window as lines (ADR 0033)", () => {
  it("a co-signed buy and a paid fee are facts that look off; buyers in the creation's block an indication", async () => {
    const B = (await import("../domain/fixtures/cases-bc.js")).caseFacts("B").facts;
    const { analyzeCase } = await import("../engine/analyze.js");
    const { presentCase } = await import("../presenters/index.js");
    const [t1, t2, t3] = B.transactions;
    const facts = structuredClone(B);
    facts.launch_window = {
      create_slot: 1,
      complete: false,
      cosigned_buys: [t1?.signature ?? ""],
      creator_paid_fee_for: [t2?.signature ?? ""],
      same_slot_buyers: [B.holdings[0]?.owner ?? ""],
      same_slot_signatures: [t3?.signature ?? ""],
      next_slot_buyers: [],
      read_at: facts.cutoff,
      source: "helius-history",
    };
    const summary = presentCase({ facts, analysis: analyzeCase(facts), view: null, saved: [] }).modules.summary;
    const answer = answerOf(summary.signals, ALL_READY);
    const line = (title: string) => answer.items.find(i => i.title === title);
    expect(line("The creator signed other wallets' buys at launch")).toMatchObject({ kind: "off", level: "fact" });
    expect(line("The creator paid other buyers' fees at launch")).toMatchObject({ kind: "off", level: "fact" });
    expect(line("Wallets bought in the same block as the creation")).toMatchObject({ kind: "off", level: "indication" });
    expect(answer.items[0]?.title).toBe("The creator signed other wallets' buys at launch");
    expect(JSON.stringify(answer)).not.toMatch(/bundle/i);
  });
});
