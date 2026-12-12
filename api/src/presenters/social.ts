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
  captured: template("present.social.captured", (p: { day: string }) => `seen in an archive capture of ${p.day}; where it stands now is not read`, [{ day: "03-13" }]),
  missingLater: template(
    "present.social.missing_later",
    (p: { captured: string; missing: string }) => `a capture of ${p.captured} shows it; a capture of the same URL on ${p.missing} no longer does`,
    [{ captured: "03-13", missing: "03-20" }],
  ),
  idNotRead: template("present.social.id_not_read", () => "not read", [{}]),
  idNotReadNote: template("present.social.id_not_read_note", () => "no capture shows it and the X API did not give it; followed by username", [{}]),
  linkedPost: template(
    "present.social.linked_post",
    (p: { handle: string; post: string }) => `@${p.handle} · post ${p.post}`,
    [{ handle: "Donnieonchain", post: "2066990360115683402" }],
  ),
  linkedPostNote: template(
    "present.social.linked_post_note",
    (p: { symbol: string }) => `the post ${p.symbol}'s metadata links to; its author is not shown as the token's account`,
    [{ symbol: "ANSEM" }],
  ),
  postCaptures: template("present.social.post_captures", (p: { n: string }) => `${p.n} archive captures`, [{ n: "2" }]),
  linkedByCreator: template(
    "present.social.linked_by_creator",
    () => "listed by the token's creator; it does not show that the account took part",
    [{}],
  ),
  noLink: template("present.social.no_link", (p: { symbol: string }) => `none: ${p.symbol}'s metadata links no X account`, [{ symbol: "Max" }]),
  linkNotRead: template(
    "present.social.link_not_read",
    (p: { symbol: string }) => `not read: ${p.symbol}'s off-chain metadata, where its creator lists its links, could not be read`,
    [{ symbol: "Max" }],
  ),
  sourcesRead: template("present.social.sources_read", (p: { items: string }) => p.items, [{ items: "Wayback Machine: 6 captures, 2024-04-15 to 2026-08-15 · X API: not read" }]),
  coverageItem: template(
    "present.social.coverage_item",
    (p: { who: string; outcome: string; count?: string; from?: string; to?: string }) =>
      `${p.who}: ${p.outcome}${p.count === undefined ? "" : `, ${p.count}`}${p.from === undefined || p.to === undefined ? "" : `, ${p.from} to ${p.to}`}`,
    [{ who: "Wayback Machine", outcome: "answered", count: "6 captures", from: "2024-04-15", to: "2026-08-15" }, { who: "X API", outcome: "not read" }],
  ),
  note: template(
    "present.social.note",
    () =>
      "We can only show posts and profile states that someone captured. Deleted posts without a capture cannot be recovered, and changes between captures are unknown.",
    [{}],
  ),
};
const WORDS = ["zero", "one", "two", "three", "four", "five", "six"];

/** How the module names each source in its coverage. */
const SOURCE_NAMES: Record<string, string> = { "x-api": "X API", "archive-today": "archive.today", wayback: "Wayback Machine", "token-metadata": "Token metadata" };
const OUTCOMES: Record<string, string> = { answered: "answered", nothing: "answered with nothing", failed: "did not answer", not_queried: "not read" };

/** Live: the coverage of the read, row and structured field (contract-changes.md C19). */
function coverageOf(p: Presenting): { row: Record<string, unknown>[]; field: Record<string, unknown> } {
  const entries = (p.facts.coverage ?? []).filter(c => c.module === "social");
  if (p.facts.coverage === undefined) return { row: [], field: {} };
  const items = entries.map(c =>
    T.coverageItem({
      who: SOURCE_NAMES[c.source] ?? c.source,
      outcome: OUTCOMES[c.outcome] ?? c.outcome,
      ...(c.count === undefined ? {} : { count: `${count(c.count)} ${c.count === 1 ? "item" : "items"}` }),
      ...(c.from === null || c.to === null ? {} : { from: c.from.slice(0, 10), to: c.to.slice(0, 10) }),
    }),
  );
  return {
    row: [{ k: "Sources read", v: T.sourcesRead({ items: items.join(" · ") }) }],
    field: {
      coverage: entries.map(c => ({
        source: c.source,
        what: c.what,
        outcome: c.outcome,
        from: c.from,
        to: c.to,
        ...(c.count === undefined ? {} : { count: c.count }),
        detail: c.detail,
      })),
    },
  };
}

export function presentSocial(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { facts, analysis } = p;
  const coverage = coverageOf(p);
  const social = analysis.social;
  const partial = analysis.modules.social === "partial";
  const gaps = p
    .gaps(g => g.module === "social" && (g.kind === "source_unavailable" || g.kind === "capture_missing" || g.kind === "unconfirmed_deletion" || g.kind === "unverifiable"))
    .map(g => ({ tag: g.kind === "source_unavailable" ? "partial" : "open", text: g.module_text ?? g.text, ...p.evField(g.evidence) }));
  const sources = p.sources([
    ...(facts.social?.profiles.map(s => s.source) ?? []),
    ...(facts.social?.posts.map(s => s.source) ?? []),
    ...(facts.social?.captures.map(c => c.archive) ?? []),
    ...facts.source_reads.filter(r => r.module === "social").map(r => r.source),
  ]);
  if (social === null) {
    /* Live: what the metadata links instead of an account (a post, or nothing), and what was read. */
    const link = facts.social_link;
    /* The metadata was not read: whether it links an account is not known, and nothing says "none". */
    const metadataFailed = facts.source_reads.some(r => r.module === "social" && r.source === "token-metadata" && r.outcome !== "ok");
    const linkRows = (): Record<string, unknown>[] => {
      if (facts.coverage === undefined) return [];
      if (metadataFailed) return [{ k: "Linked account", v: T.linkNotRead({ symbol: facts.token.symbol }) }];
      if (link?.kind === "account") return [{ k: "Linked account", v: link.url, note: "Linked in token metadata; account history was not read." }];
      if (link === null || link === undefined || link.kind !== "post") return [{ k: "Linked account", v: T.noLink({ symbol: facts.token.symbol }) }];
      return [
        { k: "Linked post", v: T.linkedPost({ handle: link.handle ?? "unknown", post: link.post_id ?? "" }), note: T.linkedPostNote({ symbol: facts.token.symbol }) },
        { k: "Post captures", v: T.postCaptures({ n: count(link.captures.length) }) },
      ];
    };
    return {
      payload: { ...(partial ? { partial: true } : {}), account_id: metadataFailed || facts.social_link?.kind === "account" ? "not read" : "no linked account", account: [...linkRows(), ...coverage.row], handles: [], timeline: [], gaps, note: T.note({}), ...coverage.field },
      sources,
    };
  }

  const firstGap = social.capture_gaps[0];
  const account: Record<string, unknown>[] = [
    social.account_id === null ? { k: "Account ID", v: T.idNotRead({}), note: T.idNotReadNote({}) } : { k: "Account ID", v: social.account_id, note: T.stable({}) },
    ...(social.current_username === null
      ? facts.social_link?.handle === undefined
        ? []
        : [{ k: "Username in the metadata", v: `@${facts.social_link.handle}` }]
      : [{ k: "Current username", v: `@${social.current_username}` }]),
    {
      k: "Linked by",
      v: T.linkedBy({ symbol: facts.token.symbol, metadata: social.linked_by.includes("metadata_link"), pinned: social.linked_by.includes("pinned_post") }),
      /* The creator writes the metadata: anyone can list any account, a celebrity's included. */
      ...(social.linked_by.includes("metadata_link") ? { note: T.linkedByCreator({}) } : {}),
      ...p.evField(social.linked_evidence),
    },
    ...(social.mentions === null ? [] : [{ k: "Mentions of the mint", v: T.mentions({ n: count(social.mentions) }) }]),
    {
      k: "Captures",
      v: T.captures({ archives: social.archives_answered.length, captures: count(social.capture_count) }),
      ...(firstGap === undefined
        ? {}
        : {
            note:
              firstGap.from.slice(0, 4) === firstGap.to.slice(0, 4)
                ? T.noCaptures({ from: shortDate(firstGap.from), to: shortDate(firstGap.to) })
                : T.noCaptures({ from: firstGap.from.slice(0, 10), to: firstGap.to.slice(0, 10) }),
          }),
    },
    ...coverage.row,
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
          /* From archives, a post is only what the captures show: never "deleted". */
          ...(post.state === "captured" && post.captured_at !== undefined ? { accNote: T.captured({ day: shortDate(post.captured_at) }) } : {}),
          ...(post.state === "missing_later" && post.captured_at !== undefined && post.missing_at !== undefined
            ? { accNote: T.missingLater({ captured: shortDate(post.captured_at), missing: shortDate(post.missing_at) }) }
            : {}),
          ...p.evField(post.evidence, "accEv"),
        },
      })),
  ]
    .sort((a, b) => a.at.localeCompare(b.at))
    .map(entry => entry.row);

  return {
    payload: {
      ...(partial ? { partial: true } : {}),
      account_id:
        social.account_id === null ? `X account @${social.current_username ?? facts.social_link?.handle ?? "unknown"} (no numeric id read)` : `X account ${social.account_id}`,
      account,
      handles,
      timeline,
      gaps,
      note: T.note({}),
      ...coverage.field,
    },
    sources,
  };
}
