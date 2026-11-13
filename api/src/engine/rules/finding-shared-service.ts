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
  (p: { a: string; b: string; service: string; apart: string }) => `${p.a} and ${p.b} were funded by the same ${p.service} ${p.apart} apart.`,
  [
    { a: "5nxU…DiP4", b: "6eYv…Q11h", service: "exchange hot wallet", apart: "39 minutes" },
    { a: "5nxU…DiP4", b: "6eYv…Q11h", service: "high-activity wallet (no third-party label)", apart: "2 minutes" },
  ],
);
const many = template(
  `${id}.many`,
  (p: { wallets: string; service: string; window: string; bought?: string; within?: string }) =>
    `${p.wallets} were funded by the same ${p.service} within ${p.window}${p.bought === undefined ? "" : ` and bought ${p.bought} within ${p.within} of each other`}.`,
  [{ wallets: "6pYe…Figor, A11r…ZnN9 and 3sMK…EXcp", service: "exchange hot wallet", window: "four minutes", bought: "11.2%", within: "a minute" }],
);

/** What kind of service it is, by its label's category: only an exchange is called an exchange (audit P7). */
const SERVICE_NAMES: Record<string, string> = {
  exchange: "exchange hot wallet",
  bridge: "bridge",
  market_maker: "market maker's wallet",
  high_activity: "high-activity wallet (no third-party label)",
};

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
    /* Only the fundings the links stand on (each within the shared-service window), not every funding from any service ever. */
    const cited = new Set(chain.flatMap(l => l.keys.flatMap(key => ctx.evidence.signaturesOf(key))));
    const fundings = ctx.solTransfers(m => ctx.isService(m.from) && wallets.includes(m.to) && cited.has(m.tx.signature));
    const categories = [...new Set(fundings.map(m => ctx.serviceCategory(m.from) ?? "service"))];
    const serviceName = categories.length === 1 ? (SERVICE_NAMES[categories[0] ?? ""] ?? "service") : "service";
    const first = fundings[0];
    const last = fundings.at(-1);
    if (first === undefined || last === undefined) continue;
    let text: string;
    if (wallets.length === 2) {
      text = pair({ a: short(wallets[0] ?? ""), b: short(wallets[1] ?? ""), service: serviceName, apart: apart(Math.round((Date.parse(last.tx.at) - Date.parse(first.tx.at)) / 1000)) });
    } else {
      const buys = wallets.flatMap(w => ctx.buys(m => m.to === w).slice(0, 1)).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
      const bought = buys.reduce((sum, m) => sum + BigInt(m.raw), 0n);
      const buyMinutes = buys.length < 2 ? undefined : minutesBetween(buys[0]?.tx.at ?? "", buys.at(-1)?.tx.at ?? "");
      text = many({
        wallets: list(wallets.map(short)),
        service: serviceName,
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
