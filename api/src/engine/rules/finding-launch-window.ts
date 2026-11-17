import { count } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";

/*
 * The launch window (ADR 0033): what the bonding curve's first transactions show right at the create,
 * read with no extra request. Two facts, each proven by the transactions themselves: the creator signed
 * other wallets' buys, or paid their network fee. One indication: wallets other than the creator bought
 * in the create's own block, which is how a launch is bought before anyone else can see it; a sniping
 * bot can land there too, so it is never more than an indication, and nothing here names an owner.
 */

export const cosignedId = "finding.launch_cosigned";
export const feePayerId = "finding.launch_fee_payer";
export const sameBlockId = "finding.launch_same_block";

const cosigned = template(
  `${cosignedId}.text`,
  (p: { n: string; plural: boolean }) => `The creator signed ${p.n} buy${p.plural ? "s" : ""} by other wallets among the first transactions after the launch.`,
  [{ n: "2", plural: true }, { n: "1", plural: false }],
);
const cosignedWhy = template(`${cosignedId}.why`, () => "A buy signed by the creator was sent with the creator's key, whoever received the tokens.", [{}]);
const feePayer = template(
  `${feePayerId}.text`,
  (p: { n: string; plural: boolean }) => `The creator paid the network fee of ${p.n} buy${p.plural ? "s" : ""} by other wallets among the first transactions after the launch.`,
  [{ n: "3", plural: true }, { n: "1", plural: false }],
);
const feePayerWhy = template(`${feePayerId}.why`, () => "Paying another wallet's fee means the creator sent that transaction.", [{}]);
const sameBlock = template(
  `${sameBlockId}.text`,
  (p: { n: string; plural: boolean }) =>
    `${p.n} wallet${p.plural ? "s" : ""} other than the creator bought in the same block as the creation.`,
  [{ n: "4", plural: true }, { n: "1", plural: false }],
);
const sameBlockAlternative = template(
  `${sameBlockId}.alternative`,
  () => "A sniping bot can land a buy in the creation's block without any tie to the creator.",
  [{}],
);

/** The evidence keys of the transactions the window flagged that the case read (all of them, in live mode). */
function cite(ctx: Context, signatures: readonly string[]): string[] {
  return signatures.flatMap(s => {
    const tx = ctx.txs.find(t => t.signature === s);
    return tx === undefined ? [] : [citeTx(ctx, tx)];
  });
}

/** `finding.launch_cosigned`: buys by other wallets the creator signed. */
export function runCosigned(ctx: Context): void {
  const window = ctx.facts.launch_window;
  if (window === undefined) return;
  const cosignedKeys = cite(ctx, window.cosigned_buys);
  if (cosignedKeys.length > 0) {
    makeFinding(ctx, {
      rule: cosignedId,
      module: "deployer",
      level: "fact",
      text: cosigned({ n: count(cosignedKeys.length), plural: cosignedKeys.length !== 1 }),
      keys: cosignedKeys,
      gaps: [],
      alternatives: [],
      why: cosignedWhy({}),
      in_summary: true,
    });
    ctx.note("launch: co-signed buys", cosignedId, window.cosigned_buys);
  }
}

/** `finding.launch_fee_payer`: buys by other wallets whose fee the creator paid. */
export function runFeePayer(ctx: Context): void {
  const window = ctx.facts.launch_window;
  if (window === undefined) return;
  const feeKeys = cite(ctx, window.creator_paid_fee_for);
  if (feeKeys.length > 0) {
    makeFinding(ctx, {
      rule: feePayerId,
      module: "deployer",
      level: "fact",
      text: feePayer({ n: count(feeKeys.length), plural: feeKeys.length !== 1 }),
      keys: feeKeys,
      gaps: [],
      alternatives: [],
      why: feePayerWhy({}),
      in_summary: true,
    });
    ctx.note("launch: fees paid by the creator", feePayerId, window.creator_paid_fee_for);
  }
}

/** `finding.launch_same_block`: wallets other than the creator that bought in the creation's block. */
export function runSameBlock(ctx: Context): void {
  const window = ctx.facts.launch_window;
  if (window === undefined) return;
  const sameKeys = cite(ctx, window.same_slot_signatures);
  const buyers = window.same_slot_buyers.length;
  if (sameKeys.length > 0 && buyers > 0) {
    makeFinding(ctx, {
      rule: sameBlockId,
      module: "holders",
      level: "indication",
      text: sameBlock({ n: count(buyers), plural: buyers !== 1 }),
      keys: sameKeys,
      gaps: [],
      alternatives: [sameBlockAlternative({})],
      in_summary: true,
    });
    ctx.note("launch: buyers in the creation's block", sameBlockId, window.same_slot_signatures);
  }
}
