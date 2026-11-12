import { word } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeFinding } from "../invariants.js";

export const id = "finding.account_promotions";

/**
 * The account linked to the token posted about the deployer's earlier launches under other
 * usernames (same account id). It is an indication: a paid promotion account can promote launches
 * of creators it has nothing to do with.
 */
const text = template(
  `${id}.text`,
  (p: { count: string }) =>
    `The linked X account promoted ${p.count} earlier launch${p.count === "one" ? "" : "es"} by the same deployer under previous usernames.`,
  [{ count: "two" }, { count: "one" }],
);
const alternative = template(
  `${id}.alternative`,
  () => "a paid promotion account can post about launches of creators it has no tie to.",
  [{}],
);

export function promotions(ctx: Context): { symbol: string; at: string; username: string; capture?: string }[] {
  const social = ctx.facts.social;
  if (social === null) return [];
  const windowMs = ctx.threshold("promotionWindowDays") * 86_400_000;
  const earlier = ctx.facts.launches.filter(l => l.creator === ctx.deployer && l.created_at < ctx.createdAt);
  const states = [...social.profiles].sort((a, b) => a.observed_at.localeCompare(b.observed_at));
  const out: { symbol: string; at: string; username: string; capture?: string }[] = [];
  for (const launch of earlier) {
    const post = social.posts.find(p => p.mentions.includes(launch.mint) && Math.abs(Date.parse(p.created_at) - Date.parse(launch.created_at)) <= windowMs);
    if (post === undefined) continue;
    const state = states.filter(s => s.observed_at <= post.created_at).at(-1);
    if (state === undefined) continue;
    out.push({ symbol: launch.symbol, at: post.created_at, username: state.username, ...(state.capture_url === undefined ? {} : { capture: state.capture_url }) });
  }
  return out;
}

/** Cites the profile captures that show each promotion under its username. */
export function promotionKeys(ctx: Context, found: readonly { username: string }[]): string[] {
  const social = ctx.facts.social;
  if (social === null) return [];
  return found.flatMap(p => {
    const state = social.profiles.find(s => s.username === p.username && s.capture_url !== undefined);
    if (state?.capture_url === undefined) return [];
    return [
      ctx.evidence.social(
        { capture_url: state.capture_url, post_url: `https://x.com/${state.username}`, captured_at: state.observed_at, at: state.observed_at, source: state.source, read_at: state.read_at },
        { kind: "profile", account_id: social.account_id, username: state.username },
      ),
    ];
  });
}

export function run(ctx: Context): void {
  const social = ctx.facts.social;
  if (social === null) return;
  const current = [...social.profiles].sort((a, b) => a.observed_at.localeCompare(b.observed_at)).at(-1)?.username;
  const found = promotions(ctx).filter(p => p.username !== current);
  if (found.length === 0) return;
  const keys = promotionKeys(ctx, found);
  makeFinding(ctx, {
    rule: id,
    module: "social",
    level: "indication",
    text: text({ count: word(found.length) }),
    keys,
    gaps: [],
    alternatives: [alternative({})],
    headline: 3,
    in_summary: false,
  });
  ctx.note("account promotions", id, found.map(p => `${p.username} promoted ${p.symbol}`), ["promotionWindowDays"]);
}
