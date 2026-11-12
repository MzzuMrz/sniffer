import { count, shortDate, shortDateTime, share, short } from "../format/index.js";
import { quote } from "../text/policy.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/** 06 Social history: the linked account, its renames, the timeline next to the chain, and its gaps. */
const T = {
  stable: template("present.social.stable", () => "stable across renames", [{}]),
  linkedBy: template(
    "present.social.linked_by",
    (p: { symbol: string; metadata: boolean; pinned: boolean }) =>
      [p.metadata ? `listed in ${p.symbol}'s metadata at creation` : "", p.pinned ? "pinned post contains the mint" : ""].filter(t => t !== "").join("; "),
    [{ symbol: "GRAIN", metadata: true, pinned: true }],
  ),
  mentions: template("present.social.mentions", (p: { n: string }) => `${p.n} posts`, [{ n: "14" }]),
  captures: template(
    "present.social.captures",
    (p: { archives: number; captures: string }) => `${p.archives} archive source${p.archives === 1 ? "" : "s"} · ${p.captures} captures`,
    [{ archives: 2, captures: "23" }],
  ),
  noCaptures: template("present.social.no_captures", (p: { from: string; to: string }) => `no captures between ${p.from} and ${p.to}`, [{ from: "03-13", to: "04-01" }]),
  promoted: template(
    "present.social.promoted",
    (p: { username: string; symbol: string; day: string }) => `@${p.username} · promoted ${p.symbol} on ${p.day}`,
    [{ username: "mossmarkets", symbol: "MOSS", day: "01-08" }],
  ),
  renamed: template(
    "present.social.renamed",
    (p: { username: string; bio?: string; link?: string }) =>
      [`@${p.username}`, ...(p.bio === undefined ? [] : [`bio ${quote(p.bio)}`]), ...(p.link === undefined ? [] : [`link ${p.link}`])].join(" · "),
    [{ username: "graincoinsol", bio: "fair launch, no team wallets", link: "grainsol.example" }],
  ),
  bioChanged: template("present.social.bio_changed", (p: { bio: string }) => `bio changed to ${quote(p.bio)}`, [{ bio: "community token" }]),
  created: template("present.social.created", (p: { symbol: string; deployer: string }) => `${p.symbol} created by ${p.deployer}`, [{ symbol: "GRAIN", deployer: "D3a9…7e2c" }]),
  groupBuys: template(
    "present.social.group_buys",
    (p: { funder: string; count: string; fresh: boolean; share: string; until: string }) =>
      `${p.funder} funds ${p.count} ${p.fresh ? "fresh " : ""}wallets; they buy ${p.share} by ${p.until}`,
    [{ funder: "5Lf1…a9F3", count: "three", fresh: true, share: "18.4%", until: "17:10" }],
  ),
  sells: template("present.social.sells", (p: { share: string }) => `deployer sells ${p.share}`, [{ share: "2.0%" }]),
  sends: template("present.social.sends", (p: { share: string; to: string }) => `deployer sends ${p.share} to ${p.to}`, [{ share: "1.1%", to: "the funder" }]),
  post: template("present.social.post", (p: { text: string }) => quote(p.text), [{ text: "fair launch. no team wallets." }]),
  deleted: template("present.social.deleted", (p: { day: string }) => `archived capture; deleted by ${p.day}`, [{ day: "03-20" }]),
  note: template(
    "present.social.note",
    () =>
      "We can only show posts and profile states that someone captured. Deleted posts without a capture cannot be recovered, and changes between captures are unknown.",
    [{}],
  ),
};
const WORDS = ["zero", "one", "two", "three", "four", "five", "six"];

export function presentSocial(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { facts, analysis } = p;
  const social = analysis.social;
  const partial = analysis.modules.social === "partial";
  const gaps = p
    .gaps(g => g.module === "social" && (g.kind === "source_unavailable" || g.kind === "capture_missing" || g.kind === "unconfirmed_deletion"))
    .map(g => ({ tag: g.kind === "source_unavailable" ? "partial" : "open", text: g.module_text ?? g.text, ...p.evField(g.evidence) }));
  const sources = p.sources([
    ...(facts.social?.profiles.map(s => s.source) ?? []),
    ...(facts.social?.posts.map(s => s.source) ?? []),
    ...(facts.social?.captures.map(c => c.archive) ?? []),
    ...facts.source_reads.filter(r => r.module === "social").map(r => r.source),
  ]);
  if (social === null) {
    return { payload: { ...(partial ? { partial: true } : {}), account_id: "no linked account", account: [], handles: [], timeline: [], gaps, note: T.note({}) }, sources };
  }

  const firstGap = social.capture_gaps[0];
  const account: Record<string, unknown>[] = [
    { k: "Account ID", v: social.account_id, note: T.stable({}) },
    ...(social.current_username === null ? [] : [{ k: "Current username", v: `@${social.current_username}` }]),
    {
      k: "Linked by",
      v: T.linkedBy({ symbol: facts.token.symbol, metadata: social.linked_by.includes("metadata_link"), pinned: social.linked_by.includes("pinned_post") }),
      ...p.evField(social.linked_evidence),
    },
    ...(social.mentions === null ? [] : [{ k: "Mentions of the mint", v: T.mentions({ n: count(social.mentions) }) }]),
    {
      k: "Captures",
      v: T.captures({ archives: social.archives_answered.length, captures: count(social.capture_count) }),
      ...(firstGap === undefined ? {} : { note: T.noCaptures({ from: shortDate(firstGap.from), to: shortDate(firstGap.to) }) }),
    },
  ];

  const lastSnapshot = facts.snapshots.map(s => s.taken_at).sort().at(-1);
  const handles = social.states.map(state => ({
    date: shortDate(state.at),
    text:
      state.change === "bio"
        ? T.bioChanged({ bio: state.bio ?? "" })
        : state.promoted !== undefined
          ? T.promoted({ username: state.username, symbol: state.promoted.symbol, day: shortDate(state.promoted.at) })
          : T.renamed({ username: state.username, ...(state.bio === undefined ? {} : { bio: state.bio }), ...(state.link === undefined ? {} : { link: state.link }) }),
    ...(lastSnapshot !== undefined && state.at > lastSnapshot ? { chip: "new" } : {}),
  }));

  const timeline = [
    ...social.onchain.map(event => {
      let text: string;
      if (event.kind === "create") text = T.created({ symbol: facts.token.symbol, deployer: short(facts.token.creator) });
      else if (event.kind === "group_buys")
        text = T.groupBuys({
          funder: short(event.wallets[0] ?? ""),
          count: WORDS[event.count ?? 0] ?? String(event.count),
          fresh: event.fresh === true,
          share: share(event.raw ?? "0", p.supply),
          until: (event.until ?? event.at).slice(11, 16),
        });
      else if (event.kind === "deployer_sell") text = T.sells({ share: share(event.raw ?? "0", p.supply) });
      else text = T.sends({ share: share(event.raw ?? "0", p.supply), to: "the funder" });
      return { at: event.at, row: { when: shortDateTime(event.at), onchain: text, ...p.evField(event.evidence, "onEv") } };
    }),
    ...social.posts
      .filter(post => post.evidence.length > 0)
      .map(post => ({
        at: post.at,
        row: {
          when: shortDateTime(post.at),
          account: T.post({ text: post.text }),
          ...(post.state === "deleted" ? { gone: true } : {}),
          ...(post.deleted_by === undefined ? {} : { accNote: T.deleted({ day: shortDate(post.deleted_by) }) }),
          ...p.evField(post.evidence, "accEv"),
        },
      })),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(entry => entry.row);

  return {
    payload: {
      ...(partial ? { partial: true } : {}),
      account_id: `X account ${social.account_id}`,
      account,
      handles,
      timeline,
      gaps,
      note: T.note({}),
    },
    sources,
  };
}
