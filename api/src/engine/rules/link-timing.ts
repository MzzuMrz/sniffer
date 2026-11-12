import { secondsBetween, short, shortDate } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeLink } from "../invariants.js";
import { citeGroup } from "./cite.js";
import { apart } from "./link-shared-service.js";
import { caseWallets, signaturesOf } from "./scope.js";

export const id = "link.timing";

/**
 * Two holders that bought within the timing window (or in the same slot), with nothing else
 * between them, are a weak link (rule 3). It is not created when the two are already joined by
 * another link: a coincidence adds nothing to a transaction.
 */

const reason = template(
  `${id}.reason`,
  (p: { apart: string; day: string; sameSlot: boolean }) =>
    `Both bought ${p.sameSlot ? "in the same slot" : `${p.apart} apart`} on ${p.day}, with no transfer between them.`,
  [
    { apart: "40 seconds", day: "03-12", sameSlot: false },
    { apart: "0 seconds", day: "03-12", sameSlot: true },
  ],
);
const caveat = template(
  `${id}.caveat`,
  () => "Many wallets buy in the first minutes of a launch. Timing alone is a weak link and is not counted in any group.",
  [{}],
);

export function run(ctx: Context): void {
  const wallets = caseWallets(ctx);
  const firstBuy = new Map<string, ReturnType<Context["buys"]>[number]>();
  for (const buy of ctx.buys(m => wallets.has(m.to) && m.to !== ctx.deployer)) if (!firstBuy.has(buy.to)) firstBuy.set(buy.to, buy);
  const buys = [...firstBuy.values()].sort((a, b) => a.tx.at.localeCompare(b.tx.at));
  const joined = (a: string, b: string) => ctx.out.links.some(l => (l.from === a && l.to === b) || (l.from === b && l.to === a));
  const connected = reachability(ctx);

  for (let i = 1; i < buys.length; i++) {
    const a = buys[i - 1];
    const b = buys[i];
    if (a === undefined || b === undefined) continue;
    const gap = secondsBetween(a.tx.at, b.tx.at);
    const sameSlot = a.tx.slot === b.tx.slot;
    if (gap > ctx.threshold("timingWindowSeconds") && !sameSlot) continue;
    if (joined(a.to, b.to) || connected(a.to, b.to)) continue;
    makeLink(ctx, {
      rule: id,
      from: a.to,
      to: b.to,
      type: "timing",
      level: "weak",
      reason: reason({ apart: apart(gap), day: shortDate(b.tx.at), sameSlot }),
      caveat: caveat({}),
      title_from: a.to,
      keys: [citeGroup(ctx, [a.tx, b.tx], { kind: "buys", wallets: [a.to, b.to] })],
      gaps: [],
      at: a.tx.at,
    });
    ctx.note(`link ${short(a.to)}-${short(b.to)}`, id, signaturesOf([a, b]), ["timingWindowSeconds"]);
  }
}

/** Whether two wallets are already joined, directly or through other wallets, by non-weak links. */
function reachability(ctx: Context): (a: string, b: string) => boolean {
  return (a, b) => {
    const seen = new Set([a]);
    const queue = [a];
    while (queue.length > 0) {
      const current = queue.shift() ?? "";
      for (const link of ctx.out.links.filter(l => l.level !== "weak")) {
        const next = link.from === current ? link.to : link.to === current ? link.from : undefined;
        if (next !== undefined && !seen.has(next)) {
          if (next === b) return true;
          seen.add(next);
          queue.push(next);
        }
      }
    }
    return false;
  };
}
