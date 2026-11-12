import { capitalized, minutesElapsed, minutesInWords, sol } from "../../format/index.js";
import { quote } from "../../text/policy.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";
import { citeTx } from "./cite.js";
import { promotionKeys, promotions } from "./finding-account-promotions.js";

export const id = "finding.post_vs_chain";

/**
 * A post of the linked account next to what the chain shows at that moment, side by side and
 * without judging either: a claim of no dev buy next to the dev buy in the create; a claim of no
 * team wallets next to the group that had just finished buying.
 */
const noDevBuy = template(
  `${id}.no_dev_buy`,
  (p: { after: string; amount: string }) =>
    `${p.after} after the create, the linked account posted that the dev bought nothing; the create transaction includes a ${p.amount} dev buy.`,
  [{ after: "Six minutes", amount: "2.00 SOL" }],
);
const afterGroup = template(
  `${id}.after_group`,
  (p: { promoted?: string; said: string; after: string; group: string }) =>
    `The linked account ${p.promoted === undefined ? "" : `promoted ${p.promoted} under earlier usernames, and `}posted ${quote(p.said)} ${p.after} after the ${p.group} finished buying.`,
  [{ promoted: "MOSS and TALLOW", said: "no team wallets", after: "two minutes", group: "cluster" }],
);

export function run(ctx: Context): void {
  const social = ctx.facts.social;
  if (social === null) return;
  const create = ctx.txs.find(tx => tx.signature === ctx.facts.token.create_signature);
  const devBuy = create?.moves.find(m => m.from === ctx.deployer && m.asset === "SOL");

  for (const post of social.posts.filter(p => p.capture !== null)) {
    const capture = post.capture;
    if (capture === null) continue;
    const postKey = ctx.evidence.social(
      { ...capture, at: post.created_at, source: capture.archive, read_at: post.read_at },
      { kind: "post", account_id: social.account_id, text: post.text, state: post.state, deleted_at: post.delete_event_at },
    );

    if (post.claims.includes("no_dev_buy") && create !== undefined && devBuy !== undefined) {
      makeFinding(ctx, {
        rule: id,
        module: "social",
        level: "fact",
        text: noDevBuy({ after: capitalized(minutesInWords(minutesElapsed(create.at, post.created_at))), amount: sol(devBuy.raw) }),
        keys: [postKey, citeTx(ctx, create)],
        gaps: [],
        alternatives: [],
        in_summary: true,
      });
      ctx.note(`post ${post.post_id}`, id, [post.post_id, create.signature]);
    }

    if (post.claims.includes("no_team_allocation")) {
      const group = ctx.out.groups[0];
      const lastBuy = group === undefined ? undefined : ctx.buys(m => group.members.includes(m.to) && m.tx.at <= post.created_at).at(-1);
      if (group === undefined || lastBuy === undefined) continue;
      const found = promotions(ctx);
      const promoted = found.map(p => p.symbol);
      makeFinding(ctx, {
        rule: id,
        module: "social",
        level: "fact",
        text: afterGroup({
          ...(promoted.length === 0 ? {} : { promoted: promoted.join(" and ") }),
          said: "no team wallets",
          after: minutesInWords(minutesElapsed(lastBuy.tx.at, post.created_at)),
          group: "cluster",
        }),
        /* The post, and the profile captures that show the promotions it is set against. */
        keys: [postKey, ...promotionKeys(ctx, found)],
        gaps: [],
        alternatives: [],
        in_summary: true,
      });
      ctx.note(`post ${post.post_id}`, id, [post.post_id, lastBuy.tx.signature]);
    }
  }
}
