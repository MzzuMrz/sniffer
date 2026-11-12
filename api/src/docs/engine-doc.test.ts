import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { RULES } from "../engine/analyze.js";
import { ENGINE_CONFIG } from "../engine/config.js";
import { GRAIN_DIFFERENCES } from "../presenters/grain-differences.js";

/* docs/backend/engine.md documents every rule, every threshold with its value and every difference. */

const doc = readFileSync(new URL("../../../docs/backend/engine.md", import.meta.url), "utf8");
const tableRow = (first: string): string | undefined => doc.split("\n").find(line => line.startsWith(`| ${first} |`));

describe("docs/backend/engine.md", () => {
  it.each(RULES.map(rule => rule.id))("documents rule %s in the rules table", id => {
    expect(tableRow(`\`${id}\``), id).toBeDefined();
  });

  it.each(Object.entries(ENGINE_CONFIG))("documents threshold %s with its value", (name, threshold) => {
    const row = tableRow(`\`${name}\``);
    expect(row, name).toBeDefined();
    expect(row?.split("|")[2]?.trim(), name).toBe(String(threshold.value));
  });

  it.each(GRAIN_DIFFERENCES.map(d => d.id))("documents difference %s", id => {
    expect(tableRow(id), id).toBeDefined();
  });

  it("documents nothing that is not there", () => {
    const ids = doc.split("\n").flatMap(line => /^\| (D-\d{2}) \|/.exec(line)?.[1] ?? []);
    expect(ids).toEqual(GRAIN_DIFFERENCES.map(d => d.id));
    const rules = doc.split("\n").flatMap(line => /^\| `([a-z]+\.[a-z_]+)` \|/.exec(line)?.[1] ?? []);
    expect(rules).toEqual(RULES.map(rule => rule.id));
  });
});
