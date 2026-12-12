import { creatorSolLedger } from "../engine/creator-activity.js";
import { Context } from "../engine/context.js";
import { shortDateTime, shortDay, sol, share } from "../format/index.js";
import type { Hop } from "../domain/analysis.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/** 05 Funding trace: the hops in three phases around the create, with where the trace ends. */
const T = {
  withdrawal: template("present.funding.withdrawal", () => "withdrawal; the exchange's customer is not visible onchain", [{}]),
  untraced: template("present.funding.untraced", () => "second inflow, not traced yet", [{}]),
  devBuy: template("present.funding.dev_buy", (p: { share: string; basis?: string }) => `dev buy, ${p.share} of ${p.basis ?? "current"} supply`, [{ share: "3.1%" }]),
  bridge: template("present.funding.bridge", () => "destination chain and address not resolved", [{}]),
  bridgeIn: template("present.funding.bridge_in", () => "came in through a bridge; the other chain is not visible from Solana", [{}]),
  deposit: template("present.funding.deposit", () => "deposit to an exchange; what happened after is not visible onchain", [{}]),
  activity: template("present.funding.activity", () => "service-like transaction rate, no third-party label; not followed", [{}]),
  program: template("present.funding.program", () => "account controlled by a program; not followed", [{}]),
  depth: template("present.funding.depth", () => "not traced further: the trace reached its depth limit", [{}]),
  coverage: template("present.funding.coverage", () => "not followed: the trace follows the largest transfers of each wallet", [{}]),
};
const PHASES: [Hop["phase"], string][] = [
  ["origin", "Origin"],
  ["launch_day", "Distribution on launch day"],
  ["after_launch", "After launch"],
];
const TAGS: Record<Hop["kind"], string[]> = {
  transfer: ["transfer"],
  dev_buy: ["swap"],
  sell: ["swap"],
  token_transfer: ["transfer"],
  liquidity: ["liquidity"],
  bridge: ["transfer", "end"],
  untraced: ["end"],
};

/** The note of a hop where the trace stops, by why it stops. */
function endNote(reason: string | undefined): string | undefined {
  switch (reason) {
    case "service_bridge":
      return T.bridgeIn({});
    case "service_exchange":
      return T.deposit({});
    case "service_activity":
      return T.activity({});
    case "program":
      return T.program({});
    case "depth":
      return T.depth({});
    case "coverage":
      return T.coverage({});
    default:
      return undefined;
  }
}

export function presentFunding(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { facts, analysis } = p;
  const mint = facts.token.mint;
  const amount = (hop: Hop): string => {
    const token = hop.amounts.find(a => a.asset === mint);
    const solAmount = hop.amounts.find(a => a.asset === "SOL");
    if (hop.kind === "sell" && token !== undefined && solAmount !== undefined) return `${share(token.raw, p.supply)} -> ${sol(solAmount.raw)}`;
    if (hop.kind === "liquidity" && token !== undefined && solAmount !== undefined) return `${share(token.raw, p.supply)} + ${sol(solAmount.raw)}`;
    if (token !== undefined) return `${share(token.raw, p.supply)} ${facts.token.symbol}`;
    return solAmount === undefined ? "" : sol(solAmount.raw);
  };
  const name = (address: string, hop: Hop): string => {
    if (p.categoryOf(address) === "pool") return hop.kind === "liquidity" ? `${p.venue(address)} ${facts.token.symbol}/SOL` : `${p.venue(address)} pool`;
    if (p.categoryOf(address) === "launchpad") return p.venue(address);
    return p.display(address);
  };
  const createTx = facts.transactions.find(tx => tx.signature === facts.token.create_signature);
  const createBuy = createTx?.moves.find(m => m.to === facts.token.creator && m.asset === mint);

  const groups = PHASES.map(([phase, label]) => ({
    label,
    hops: analysis.hops
      .filter(h => h.phase === phase)
      .map(hop => {
        const fromService = p.isService(hop.from);
        const toService = p.isService(hop.to);
        const end = hop.ends === undefined ? undefined : analysis.gaps.find(g => g.id === hop.ends);
        const note =
          hop.kind === "untraced"
            ? T.untraced({})
            : hop.kind === "dev_buy" && createBuy !== undefined
              ? T.devBuy({ share: share(createBuy.raw, BigInt(createTx?.initial_supply_raw ?? p.supply)), basis: createTx?.initial_supply_raw === undefined ? "current" : "initial" })
              : hop.kind === "bridge"
                ? T.bridge({})
                : fromService && p.categoryOf(hop.from) === "exchange"
                  ? T.withdrawal({})
                  : endNote(end?.reason);
        /* Where the trace stops is tagged `end`; a withdrawal from a service says it in its note (data.js). */
        const tags = end !== undefined && !TAGS[hop.kind].includes("end") && !fromService ? [...TAGS[hop.kind], "end"] : TAGS[hop.kind];
        return {
          when: hop.at === undefined ? `${shortDay(hop.day)} ??:??` : shortDateTime(hop.at),
          from: name(hop.from, hop),
          ...(fromService ? { fromNote: p.categoryOf(hop.from) === "high_activity" ? "high activity; service unverified" : "known service" } : {}),
          to: name(hop.to, hop),
          ...(toService ? { toNote: p.categoryOf(hop.to) === "high_activity" ? "high activity; service unverified" : "known service" } : hop.to === facts.token.creator ? { toNote: "deployer" } : {}),
          amount: amount(hop),
          tags,
          ...p.evField(hop.evidence),
          ...(note === undefined ? {} : { note }),
        };
      }),
  })).filter(g => g.hops.length > 0);

  const labelSources = facts.wallets.flatMap(w => w.labels.map(l => l.label_source));
  return { payload: { groups, ...(p.facts.history_reads === undefined ? {} : { sol_ledger: creatorSolLedger(new Context(p.facts)) }) }, sources: p.sources([...facts.transactions.map(t => t.source), ...labelSources]) };
}
