import type { Context } from "../context.js";
import { makeCheck, makeGap } from "../invariants.js";

export const id = "check.transfer_fees";

const SPL_TOKEN = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
/** Token-2022 extensions that let an authority take value on transfer or block it. */
const RISKY = ["transferFeeConfig", "transferHook", "permanentDelegate", "pausableConfig", "defaultAccountState", "nonTransferable"];

/**
 * Transfer fees and hooks exist only in Token-2022. The original SPL Token program has none, so
 * the check is `clear` (not applicable); a Token-2022 mint is `detected` when it carries one.
 */
export function run(ctx: Context): void {
  const read = ctx.facts.account_reads.find(r => r.kind === "mint" && r.outcome === "ok");
  const program = read?.observed.owner_program ?? ctx.facts.token.token_program;
  if (program !== SPL_TOKEN && read?.observed.extensions === undefined) {
    const gap = makeGap(ctx, { rule: id, module: "security", kind: "check_failed", tag: "open", text: "Token-2022 extensions were not read; permanentDelegate, defaultAccountState and transfer controls remain unverified.", keys: [] });
    makeCheck(ctx, { check: "transfer_fees", state: "unverified", observed: { program, applicable: true }, gap: gap.id, keys: [], source: ctx.facts.token.source, read_at: ctx.facts.token.read_at });
    return;
  }
  const extensions = read?.observed.extensions ?? [];
  const risky = extensions.filter(e => RISKY.includes(e));
  makeCheck(ctx, {
    check: "transfer_fees",
    state: program === SPL_TOKEN || risky.length === 0 ? "clear" : "detected",
    observed: { program, extensions: risky, applicable: program !== SPL_TOKEN, extension_status: Object.fromEntries(RISKY.map(e => [e, extensions.includes(e) ? "present" : "absent"])) },
    keys: [],
    source: read?.source ?? ctx.facts.token.source,
    read_at: read?.read_at ?? ctx.facts.token.read_at,
  });
  ctx.note("transfer_fees", id, [read === undefined ? `token program ${program} (token read)` : `mint account ${read.account} at slot ${String(read.slot)}`]);
}
