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
 *
 * Hardening (ADR 0008, audit P8): links that may not join groups (an unused transfer to a wallet
 * with its own history) are left out, and two clusters are never merged by a single link. A link
 * between two members whose removal splits a component into two parts with two or more members
 * each is that single link: it stays on the map, and each side is its own cluster. A hub's funding
 * of a member is not such a link: the common funder is what a cluster is made of.
 */
export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const hubSet = hubs(ctx, wallets);
  const isMember = (w: string) => !hubSet.has(w) && w !== ctx.deployer && ctx.holding(w) > 0n && !ctx.isKnownAccount(w);
  const eligible = ctx.out.links.filter(l => l.level !== "weak" && l.joinsGroups !== false);
  const strong = withoutSingleBridges(eligible, isMember);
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
      .filter(isMember)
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

/** The wallets reachable from `start` through `links`. */
function reach(links: readonly LinkDraft[], start: string): Set<string> {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0) {
    const current = queue.shift() ?? "";
    for (const link of links) {
      const next = link.from === current ? link.to : link.to === current ? link.from : undefined;
      if (next !== undefined && !seen.has(next)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/**
 * Drops every link between two members that is the only connection between two parts with two or
 * more members each (a bridge between two would-be clusters), until none is left.
 */
function withoutSingleBridges(links: readonly LinkDraft[], isMember: (wallet: string) => boolean): LinkDraft[] {
  let kept = [...links];
  for (let changed = true; changed; ) {
    changed = false;
    for (const link of kept) {
      if (!isMember(link.from) || !isMember(link.to)) continue;
      const rest = kept.filter(l => l !== link);
      const side = reach(rest, link.from);
      if (side.has(link.to)) continue;
      const other = reach(rest, link.to);
      const membersOf = (part: Set<string>) => [...part].filter(isMember).length;
      if (membersOf(side) >= 2 && membersOf(other) >= 2) {
        kept = rest;
        changed = true;
        break;
      }
    }
  }
  return kept;
}
