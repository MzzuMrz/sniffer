import { describe, expect, it } from "vitest";
import { watchRulesConfigSchema } from "../contract/index.js";
import { parseOrFail } from "../testing/expect-schema.js";
import { loadWebContract } from "../testing/web-contract.js";
import { resolveRule, resolveRules, ruleFromId, WATCH_RULE_CATALOG } from "./catalog.js";

/*
 * Rules by id (contract-changes.md C06): every text WATCH_RULES offers is one rule of the catalog,
 * with its default parameters; the seed's free text is resolved to the same ids; a text that names
 * no rule is not guessed; a rule by id takes its parameters and gets its label from them.
 */

const web = loadWebContract();
const watchRules = parseOrFail(watchRulesConfigSchema, web.constant("WATCH_RULES"), "WATCH_RULES");
const seed = web.constant("SEED") as { watches: { kind: "token" | "wallet" | "account"; rule: string }[] };

describe("watch rule catalog", () => {
  it("has one rule for every text of WATCH_RULES, of its kind, and nothing else", () => {
    const offered = Object.entries(watchRules).flatMap(([kind, labels]) => labels.map(label => [kind, label]));
    expect(WATCH_RULE_CATALOG.map(r => [r.kind, r.label])).toEqual(offered);
    for (const [kind, label] of offered) expect(resolveRule(kind as "token", label ?? "")?.label).toBe(label);
  });

  it("resolves every rule of the seed's free text to an id with its parameters", () => {
    expect(seed.watches.map(w => resolveRules(w.kind, w.rule).map(r => [r.rule_id, r.params]))).toEqual([
      [
        ["token.cluster_change_over", { min_pct: 0.5 }],
        ["token.authority_or_metadata_change", {}],
        ["token.new_pool", {}],
      ],
      [
        ["wallet.creates_token", {}],
        ["wallet.sends_sol_over", { min_lamports: "5000000000" }],
      ],
      [["wallet.funds_fresh_wallet", {}]],
      [
        ["account.profile_change", {}],
        ["account.new_capture", {}],
      ],
    ]);
  });

  it("does not guess a rule from text that names none, nor take a rule of another kind", () => {
    expect(resolveRule("wallet", "does something odd")).toBeNull();
    expect(resolveRule("token", "creates a token")).toBeNull();
    expect(ruleFromId("token", "wallet.creates_token")).toBeNull();
    expect(ruleFromId("wallet", "wallet.unknown")).toBeNull();
  });

  it("takes parameters by id and labels the rule with them", () => {
    expect(ruleFromId("wallet", "wallet.sends_sol_over", { min_lamports: "12500000000" })).toEqual({
      rule_id: "wallet.sends_sol_over",
      params: { min_lamports: "12500000000" },
      label: "sends more than 12.50 SOL",
    });
    expect(ruleFromId("token", "token.cluster_change_over", { min_pct: 1 })?.label).toBe("cluster changes by more than 1%");
  });
});
