import { list, minutesBetween, share, short, word } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { apart } from "./link-shared-service.js";

export const id = "finding.shared_service";

/**
 * The weak links of one service, as one weak finding for the holder map: who was funded by the
 * same service and how close in time. Never more than weak (rule 3), never a group.
 */
const pair = template(
  `${id}.pair`,
  (p: { a: string; b: string; apart: string }) => `${p.a} and ${p.b} were funded by the same exchange hot wallet ${p.apart} apart.`,
  [{ a: "5nxU…DiP4", b: "6eYv…Q11h", apart: "39 minutes" }],
);
const many = template(
  `${id}.many`,
  (p: { wallets: string; window: string; bought?: string; within?: string }) =>
    `${p.wallets} were funded by the same exchange hot wallet within ${p.window}${p.bought === undefined ? "" : ` and bought ${p.bought} within ${p.within} of each other`}.`,
  [{ wallets: "6pYe…Figor, A11r…ZnN9 and 3sMK…EXcp", window: "four minutes", bought: "11.2%", within: "a minute" }],
);

export function run(ctx: Context): void {
  const service = ctx.out.links.filter(l => l.type === "shared_service");
  const chains: (typeof service)[] = [];
  for (const link of service) {
    const chain = chains.find(c => c.some(l => l.to === link.from || l.from === link.to));
    if (chain === undefined) chains.push([link]);
    else chain.push(link);
  }
  for (const chain of chains) {
    const wallets = [...new Set(chain.flatMap(l => [l.from, l.to]))];
    const fundings = ctx.solTransfers(m => ctx.isService(m.from) && wallets.includes(m.to));
    const first = fundings[0];
    const last = fundings.at(-1);
    if (first === undefined || last === undefined) continue;
    let text: string;
    if (wallets.length === 2) {
      text = pair({ a: short(wallets[0] ?? ""), b: short(wallets[1] ?? ""), apart: apart(Math.round((Date.parse(last.tx.at) - Date.parse(first.tx.at)) / 1000)) });
    } else {
      const buys = wallets.flatMap(w => ctx.buys(m => m.to === w).slice(0, 1)).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
      const bought = buys.reduce((sum, m) => sum + BigInt(m.raw), 0n);
      const buyMinutes = buys.length < 2 ? undefined : minutesBetween(buys[0]?.tx.at ?? "", buys.at(-1)?.tx.at ?? "");
      text = many({
        wallets: list(wallets.map(short)),
        window: `${word(minutesBetween(first.tx.at, last.tx.at))} minutes`,
        ...(buyMinutes === undefined ? {} : { bought: share(bought, ctx.supply), within: buyMinutes <= 1 ? "a minute" : `${word(buyMinutes)} minutes` }),
      });
    }
    makeFinding(ctx, {
      rule: id,
      module: "holders",
      level: "weak",
      text,
      keys: [...new Set(chain.flatMap(l => l.keys))],
      gaps: [],
      alternatives: [],
      in_summary: false,
    });
    ctx.note(`shared service ${wallets.map(short).join(", ")}`, id, fundings.map(m => m.tx.signature), ["sharedServiceWindowMinutes"]);
  }
}
