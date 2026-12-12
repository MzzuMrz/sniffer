import { secondsBetween, short, shortDate, word } from "../../format/index.js";
import type { TransactionFact } from "../../domain/facts.js";
import { template } from "../../text/templates.js";
import type { Context, Move } from "../context.js";
import { makeLink } from "../invariants.js";
import { citeGroup, runs } from "./cite.js";
import { caseWallets, signaturesOf } from "./scope.js";

export const id = "link.shared_service";

/**
 * Two case wallets funded by the same labeled service (an exchange, a bridge) within the window
 * are a weak link (rule 3): thousands of people withdraw from the same exchange. Consecutive
 * withdrawals are linked in time order. Withdrawals within the grouping window are one piece of
 * evidence; if the two wallets also bought within the timing window, their buys are cited too.
 */

const reason = template(
  `${id}.reason`,
  (p: { service: string; apart: string; day: string; boughtWithin?: string }) =>
    `Both were funded by withdrawals from the same ${p.service}, ${p.apart} apart on ${p.day}.${
      p.boughtWithin === undefined ? "" : ` They bought within ${p.boughtWithin} of each other.`
    }`,
  [
    { service: "exchange hot wallet", apart: "two minutes", day: "03-12" },
    { service: "exchange hot wallet", apart: "98 seconds", day: "11-06", boughtWithin: "29 seconds" },
    { service: "high-activity wallet", apart: "39 minutes", day: "11-06" },
  ],
);
const caveat = template(
  `${id}.caveat`,
  (p: { service: "exchange" | "bridge" | "service" | "high_activity" }) =>
    `${
      p.service === "exchange"
        ? "Exchange withdrawals are shared by thousands of users."
        : p.service === "bridge"
          ? "Bridge transfers are shared by many users."
          : p.service === "high_activity"
            ? "A wallet this active has no label, and its rate of transactions is that of a service used by many people."
            : "A shared service is used by many people."
    } This is shown as a weak link and is not counted in any group.`,
  [{ service: "exchange" }, { service: "bridge" }, { service: "service" }, { service: "high_activity" }],
);

/** `98 seconds`, `two minutes`, `39 minutes`. */
export function apart(seconds: number): string {
  if (seconds < 120) return `${seconds} second${seconds === 1 ? "" : "s"}`;
  const minutes = Math.round(seconds / 60);
  return `${minutes <= 10 ? word(minutes) : String(minutes)} minutes`;
}

/** Withdrawals of each service to case wallets, in time order. */
export function withdrawalsByService(ctx: Context): Map<string, Move[]> {
  const wallets = caseWallets(ctx);
  const byService = new Map<string, Move[]>();
  for (const move of ctx.solTransfers(m => ctx.isService(m.from) && wallets.has(m.to))) {
    byService.set(move.from, [...(byService.get(move.from) ?? []), move]);
  }
  return byService;
}

export function run(ctx: Context): void {
  const windowSeconds = ctx.threshold("sharedServiceWindowMinutes") * 60;
  for (const [service, withdrawals] of withdrawalsByService(ctx)) {
    const evidenceRuns = runs(withdrawals, m => m.tx.at, ctx.threshold("evidenceGroupWindowMinutes"));
    const runOf = (move: Move) => evidenceRuns.find(r => r.some(m => m.tx.signature === move.tx.signature)) ?? [move];
    for (let i = 1; i < withdrawals.length; i++) {
      const a = withdrawals[i - 1];
      const b = withdrawals[i];
      if (a === undefined || b === undefined || a.to === b.to) continue;
      const gap = secondsBetween(a.tx.at, b.tx.at);
      if (gap > windowSeconds) continue;

      const keys: string[] = [];
      const withdrawalRuns = [...new Set([runOf(a), runOf(b)])];
      for (const run of withdrawalRuns) keys.push(...citeGroup(ctx, run.map(m => m.tx), { kind: "withdrawals", wallets: run.map(m => m.to) }));

      const buyA = ctx.buys(m => m.to === a.to)[0];
      const buyB = ctx.buys(m => m.to === b.to)[0];
      let boughtWithin: string | undefined;
      if (buyA !== undefined && buyB !== undefined) {
        const buyGap = Math.abs(secondsBetween(buyA.tx.at, buyB.tx.at));
        if (buyGap <= ctx.threshold("timingWindowSeconds") || buyA.tx.slot === buyB.tx.slot) {
          boughtWithin = apart(buyGap);
          const runWallets = new Set(withdrawalRuns.flat().map(m => m.to));
          const buys = ctx.buys(m => runWallets.has(m.to));
          const isBuyOfPair = (m: Move) => m.tx.signature === buyA.tx.signature || m.tx.signature === buyB.tx.signature;
          const buyRun = runs(buys, m => m.tx.at, ctx.threshold("evidenceGroupWindowMinutes")).find(r => r.some(isBuyOfPair));
          const txs: TransactionFact[] = (buyRun ?? [buyA, buyB]).map(m => m.tx);
          keys.push(...citeGroup(ctx, txs, { kind: "buys", wallets: (buyRun ?? [buyA, buyB]).map(m => m.to) }));
        }
      }

      const category = ctx.serviceCategory(service);
      makeLink(ctx, {
        rule: id,
        from: a.to,
        to: b.to,
        type: "shared_service",
        level: "weak",
        reason: reason({
          service: category === "bridge" ? "bridge" : category === "high_activity" ? "high-activity wallet" : "exchange hot wallet",
          apart: apart(gap),
          day: shortDate(b.tx.at),
          ...(boughtWithin === undefined ? {} : { boughtWithin }),
        }),
        caveat: caveat({
          service: category === "bridge" ? "bridge" : category === "exchange" ? "exchange" : category === "high_activity" ? "high_activity" : "service",
        }),
        title_from: a.to,
        keys,
        gaps: [],
        at: a.tx.at,
      });
      ctx.note(`link ${short(a.to)}-${short(b.to)}`, id, signaturesOf([a, b]), [
        "sharedServiceWindowMinutes",
        "evidenceGroupWindowMinutes",
        "timingWindowSeconds",
      ]);
    }
  }
}
