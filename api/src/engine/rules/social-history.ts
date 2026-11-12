import { count, shortDate } from "../../format/index.js";
import { template } from "../../text/templates.js";
import type { Context } from "../context.js";
import { makeGap } from "../invariants.js";
import { citeGroup, citeTx } from "./cite.js";
import { promotions } from "./finding-account-promotions.js";

export const id = "social.history";

/**
 * The account tied to the token, followed by its numeric id: its usernames and bios over time
 * (from captures and from the platform), its posts that bear on the case, and what is missing.
 * A post is `deleted` only with a delete event; a URL that does not answer is `inaccessible` with
 * a gap, and no text calls it deleted (case C). A source that did not answer is a gap and leaves
 * the module partial (rule 4); so does a window with no captures.
 */
const captureGap = template(
  `${id}.capture_gap`,
  (p: { from: string; to: string }) => `Profile captures for ${p.from} to ${p.to}.`,
  [{ from: "03-13", to: "04-01" }],
);
const captureGapOverview = template(
  `${id}.capture_gap.overview`,
  (p: { from: string; to: string }) => `Profile captures between ${p.from} and ${p.to} are missing.`,
  [{ from: "03-13", to: "04-01" }],
);
const captureGapModule = template(
  `${id}.capture_gap.module`,
  (p: { from: string; to: string }) => `No captures exist between ${p.from} and ${p.to}, so changes in that window are unknown.`,
  [{ from: "03-13", to: "04-01" }],
);
const unavailable = template(
  `${id}.unavailable`,
  (p: { who: string; how: string; missing: string }) => `${p.who} ${p.how} on this read: ${p.missing}. The next refresh retries it.`,
  [
    { who: "archive-today", how: "did not answer", missing: "2 captures from that source are not in the timeline" },
    { who: "X API", how: "answered 429 on every retry of this read", missing: "profile history and mentions of the mint are missing" },
  ],
);
const notConfirmed = template(
  `${id}.not_confirmed`,
  (p: { posted: string; checked: string }) =>
    `The ${p.posted} post is unavailable at its URL on ${p.checked}. Deletion is not confirmed: the account may be protected or the post withheld.`,
  [{ posted: "11-06", checked: "11-11" }],
);

const HOW: Record<string, string> = {
  timeout: "did not answer",
  rate_limited: "answered 429 on every retry",
  error: "answered with an error",
  not_found: "had nothing",
};

export function run(ctx: Context): void {
  const social = ctx.facts.social;
  for (const read of ctx.facts.source_reads.filter(r => r.module === "social" && r.outcome !== "ok")) {
    const archived = social?.captures.filter(c => c.archive === read.source).length ?? 0;
    const missing = archived > 0 ? `${count(archived)} captures from that source are not in the timeline` : `${read.what} are missing`;
    const who = read.source === "x-api" || read.source === "x-account" ? "X API" : read.source;
    const how = HOW[read.outcome] ?? read.outcome;
    makeGap(ctx, { rule: id, module: "social", kind: "source_unavailable", tag: "partial", text: unavailable({ who, how, missing }), keys: [] });
  }
  if (social === null) return;

  const create = ctx.txs.find(tx => tx.signature === ctx.facts.token.create_signature);
  const linkedKeys = social.linked_by.includes("metadata_link") && create !== undefined ? [citeTx(ctx, create)] : [];

  const captures = [...social.captures].sort((a, b) => a.captured_at.localeCompare(b.captured_at));
  const gaps: { from: string; to: string }[] = [];
  for (let i = 1; i < captures.length; i++) {
    const a = captures[i - 1];
    const b = captures[i];
    if (a === undefined || b === undefined) continue;
    if (Date.parse(b.captured_at) - Date.parse(a.captured_at) > ctx.threshold("captureGapDays") * 86_400_000) {
      gaps.push({ from: a.captured_at, to: b.captured_at });
      const params = { from: shortDate(a.captured_at), to: shortDate(b.captured_at) };
      makeGap(ctx, {
        rule: id,
        module: "social",
        kind: "capture_missing",
        tag: "social",
        text: captureGap(params),
        overview_text: captureGapOverview(params),
        module_text: captureGapModule(params),
        keys: [],
      });
    }
  }

  const promoted = promotions(ctx);
  const states = [...social.profiles].sort((a, b) => a.observed_at.localeCompare(b.observed_at));
  const changes = states.map((state, i) => {
    const previous = states[i - 1];
    const change: "first" | "username" | "bio" = previous === undefined ? "first" : previous.username !== state.username ? "username" : "bio";
    const promo = promoted.find(p => p.username === state.username && (change === "first" || change === "username"));
    return {
      at: state.observed_at,
      username: state.username,
      ...(state.bio === undefined ? {} : { bio: state.bio }),
      ...(state.link === undefined ? {} : { link: state.link }),
      ...(promo === undefined ? {} : { promoted: { symbol: promo.symbol, at: promo.at } }),
      change,
    };
  });

  const posts = social.posts
    .filter(p => p.capture !== null || p.state !== "online")
    .map(post => {
      const keys: string[] = [];
      if (post.capture !== null) {
        keys.push(
          ctx.evidence.social(
            { ...post.capture, at: post.created_at, source: post.capture.archive, read_at: post.read_at },
            { kind: "post", account_id: social.account_id, text: post.text, state: post.state, deleted_at: post.delete_event_at },
          ),
        );
      }
      if (post.state === "inaccessible" && post.delete_event_at === null) {
        makeGap(ctx, {
          rule: id,
          module: "social",
          kind: "unconfirmed_deletion",
          tag: "social",
          text: notConfirmed({ posted: shortDate(post.created_at), checked: shortDate(post.last_check?.at ?? ctx.facts.cutoff) }),
          keys,
        });
      }
      return {
        post_id: post.post_id,
        at: post.created_at,
        text: post.text,
        state: post.state,
        ...(post.state === "deleted" && post.delete_event_at !== null ? { deleted_by: post.delete_event_at } : {}),
        keys,
      };
    });

  /* Onchain events from the create until a day after the last post that bears on the case. */
  const lastPost = posts.map(p => p.at).sort().at(-1) ?? ctx.createdAt;
  const until = new Date(Date.parse(lastPost) + ctx.threshold("timelineAfterLastPostHours") * 3_600_000).toISOString();
  const onchain: NonNullable<typeof ctx.out.social>["onchain"] = [];
  if (create !== undefined) onchain.push({ at: create.at, kind: "create", wallets: [ctx.deployer], keys: [citeTx(ctx, create)] });
  for (const group of ctx.out.groups) {
    const hub = group.hubs[0];
    const fundings = hub === undefined ? [] : ctx.solTransfers(m => m.from === hub && group.members.includes(m.to) && m.tx.at.slice(0, 10) === ctx.createdAt.slice(0, 10));
    const funded = [...new Set(fundings.map(m => m.to))];
    const buys = funded.flatMap(w => ctx.buys(m => m.to === w).slice(0, 1)).sort((a, b) => a.tx.at.localeCompare(b.tx.at));
    const first = fundings[0];
    const lastBuy = buys.at(-1);
    if (hub === undefined || first === undefined || lastBuy === undefined || buys.length < 2) continue;
    onchain.push({
      at: first.tx.at,
      kind: "group_buys",
      wallets: [hub, ...funded],
      raw: buys.reduce((sum, m) => sum + BigInt(m.raw), 0n).toString(),
      count: funded.length,
      fresh: funded.every(w => ctx.isFreshAt(w, fundings.find(m => m.to === w)?.tx.at ?? first.tx.at)),
      until: lastBuy.tx.at,
      keys: [citeGroup(ctx, buys.map(m => m.tx), { kind: "buys", wallets: buys.map(m => m.to) })],
    });
  }
  for (const sale of ctx.sells(m => m.from === ctx.deployer && m.tx.at <= until)) {
    onchain.push({ at: sale.tx.at, kind: "deployer_sell", wallets: [ctx.deployer], raw: sale.raw, keys: [citeTx(ctx, sale.tx)] });
  }
  for (const move of ctx.tokenTransfers(m => m.from === ctx.deployer && m.tx.at <= until)) {
    onchain.push({ at: move.tx.at, kind: "deployer_transfer", wallets: [ctx.deployer, move.to], raw: move.raw, keys: [citeTx(ctx, move.tx)] });
  }
  onchain.sort((a, b) => a.at.localeCompare(b.at));

  ctx.out.social = {
    onchain,
    account_id: social.account_id,
    current_username: states.at(-1)?.username ?? null,
    linked_by: social.linked_by,
    linked_keys: linkedKeys,
    mentions: social.mentions?.count ?? null,
    archives_answered: [...new Set(captures.map(c => c.archive))],
    capture_count: captures.length,
    capture_gaps: gaps,
    states: changes,
    posts,
  };
  ctx.note("social history", id, [social.account_id], ["captureGapDays", "promotionWindowDays", "timelineAfterLastPostHours"]);
}
