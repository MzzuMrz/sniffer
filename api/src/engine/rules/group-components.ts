import { short } from "../../format/index.js";
import type { Context } from "../context.js";
import { makeGroup, type LinkDraft } from "../invariants.js";
import { caseWallets, hubs } from "./scope.js";

export const id = "group.components";

/**
 * A group is a connected component of non-weak links that joins at least two current holders.
 * Weak links never take part (rule 3). A wallet that funds two or more case wallets is the hub
 * that ties the group together, not a member: its own share is shown apart. Wallets with no supply
 * left (former holders, a deployer at 0%) are not members either; they stay on the map.
 *
 * ADR 0008 said the funder joins the group when it holds supply. data.js counts cluster A without
 * its funder (18.4%, the funder's 1.1% shown apart), and so does this rule; the ADR is amended.
 */
export function run(ctx: Context): void {
  const strong = ctx.out.links.filter(l => l.level !== "weak");
  const wallets = caseWallets(ctx);
  const hubSet = hubs(ctx, wallets);
  const nodes = new Set(strong.flatMap(l => [l.from, l.to]));
  const seen = new Set<string>();
  let letter = 0;

  for (const start of [...nodes].sort((a, b) => firstLinkAt(strong, a).localeCompare(firstLinkAt(strong, b)))) {
    if (seen.has(start)) continue;
    const component = new Set([start]);
    const queue = [start];
    while (queue.length > 0) {
      const current = queue.shift() ?? "";
      for (const link of strong) {
        const next = link.from === current ? link.to : link.to === current ? link.from : undefined;
        if (next !== undefined && !component.has(next)) {
          component.add(next);
          queue.push(next);
        }
      }
    }
    component.forEach(w => seen.add(w));
    const hubsHere = [...component].filter(w => hubSet.has(w));
    const members = [...component]
      .filter(w => !hubSet.has(w) && w !== ctx.deployer && ctx.holding(w) > 0n && !ctx.isKnownAccount(w))
      .sort((a, b) => firstLinkAt(strong, a).localeCompare(firstLinkAt(strong, b)));
    if (members.length < 2) continue;
    const label = `Cluster ${String.fromCharCode(65 + letter)}`;
    letter += 1;
    const links: LinkDraft[] = strong.filter(l => component.has(l.from) && component.has(l.to));
    makeGroup(ctx, { id: `group-${letter}`, label, members, hubs: hubsHere, links });
    ctx.note(label, id, members.map(short));
  }
}

const firstLinkAt = (links: readonly LinkDraft[], wallet: string): string =>
  links.filter(l => l.from === wallet || l.to === wallet).map(l => l.at).sort()[0] ?? "";
