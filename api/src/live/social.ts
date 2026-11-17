import type { Coverage, PostFact, ProfileState, SocialFacts, SocialLink, SourceRead, TokenFact } from "../domain/facts.js";
import { cdxInstant, cdxTimestamp, WaybackClient, type CaptureExtract, type CdxRow } from "../providers/wayback.js";
import type { XPost, XUser } from "../providers/x.js";
import { failedRead, SOURCE, type ReadContext } from "./read-context.js";
import { pool } from "./readers.js";

/**
 * Social history in live mode (ADR 0019).
 *
 * 1. The link: what the token's metadata links to on X, as its creator published it. A profile
 *    URL ties that account to the token; a status URL is a post (often by someone else: a token
 *    linking a viral post is common) and ties no account; nothing else ties one.
 * 2. Wayback Machine: the captures of the profile (x.com and twitter.com) and of its posts since a
 *    week before the create. A few captures are read, reduced to what the module shows (username,
 *    name, bio, numeric id when the page has it, a post's text when the capture carries it).
 * 3. The X API, only when on (X's written approval and a key, ADR 0019): the account today under
 *    the linked username (stable numeric id, name, bio, pinned post) and how many posts name the
 *    mint. A pinned post that names the token is a second tie. Post texts are not read on X: a
 *    post's text is shown from an archive capture, which is its evidence.
 * 4. What was not read is coverage, source by source: the X API (off, or what it does not read),
 *    archive.today (not integrated: no API and its terms could not be read), the captures not read
 *    and their window.
 *
 * Never inferred: a deletion. A post is "captured" (a capture shows it; now is not read) or
 * "missing_later" (a capture shows it, and a later capture of the same URL got HTTP 404 or X's
 * "doesn't exist" page): both dates, no more.
 */

export type SocialOptions = {
  /** Profile captures read (spread over time, first and last included). */
  profileReads: number;
  /** Captured posts read (the closest to the create). */
  postReads: number;
  /** Captures listed per query. */
  cdxLimit: number;
  /** Epoch ms after which no capture is read. */
  deadline: number;
};

export type SocialRead = {
  social: SocialFacts | null;
  link: SocialLink | null;
  coverage: Coverage[];
  sourceReads: SourceRead[];
  /** The creator's links from the metadata, for the token (website, X, Telegram). */
  links: TokenFact["links"];
};

const RESERVED = new Set(["i", "home", "search", "hashtag", "intent", "share", "explore", "settings", "messages", "notifications", "compose"]);
const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");
/** X ids are snowflakes: their time is in the high bits (ms since 2010-11-04T01:42:54.657Z). */
export const snowflakeTime = (id: string): string | null => {
  try {
    const ms = Number((BigInt(id) >> 22n) + 1288834974657n);
    return Number.isFinite(ms) ? iso(new Date(ms)) : null;
  } catch {
    return null;
  }
};

/** What an X URL from the metadata names: an account, a post, or something else. */
export function parseXLink(raw: string): { kind: "account" | "post" | "other"; handle?: string; post_id?: string; url: string } | null {
  const text = raw.trim();
  if (text === "") return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return { kind: "other", url: text };
  }
  const host = url.hostname.toLowerCase().replace(/^(www|mobile)\./, "");
  if (host !== "x.com" && host !== "twitter.com") return { kind: "other", url: text };
  const parts = url.pathname.split("/").filter(p => p !== "");
  const handle = parts[0];
  if (handle === undefined || RESERVED.has(handle.toLowerCase()) || !/^[A-Za-z0-9_]{1,15}$/.test(handle)) return { kind: "other", url: text };
  const second = parts[1]?.toLowerCase();
  if ((second === "status" || second === "statuses") && parts[2] !== undefined && /^\d+$/.test(parts[2])) {
    return { kind: "post", handle, post_id: parts[2], url: `https://x.com/${handle}/status/${parts[2]}` };
  }
  if (parts.length === 1) return { kind: "account", handle, url: `https://x.com/${handle}` };
  return { kind: "other", url: text };
}

/** "Name (@handle) on X", "Name (@handle) / X", "Name (@handle) / Twitter": the name and the handle. */
export function parseProfileTitle(title: string | null): { display: string; handle: string } | null {
  if (title === null) return null;
  const m = /^(.*)\(@([A-Za-z0-9_]{1,15})\)\s*(?:on X|\/ X|\/ Twitter|on Twitter)\s*$/.exec(title.trim());
  if (m === null || m[2] === undefined) return null;
  return { display: (m[1] ?? "").trim(), handle: m[2] };
}

/** Whether a text names the mint, or the token's $SYMBOL as a word. */
export function mentionsToken(text: string, mint: string, symbol: string): boolean {
  if (text.includes(mint)) return true;
  const escaped = symbol.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return symbol.length >= 2 && new RegExp(`\\$${escaped}(?![A-Za-z0-9_])`, "i").test(text);
}

/** Up to n rows spread over time, the first and the last included. */
function spread<T>(rows: readonly T[], n: number): T[] {
  if (rows.length <= n) return [...rows];
  const picked = new Set<number>([0, rows.length - 1]);
  for (let i = 1; picked.size < n && i < n; i++) picked.add(Math.round((i * (rows.length - 1)) / (n - 1)));
  return [...picked].sort((a, b) => a - b).map(i => rows[i]).filter((r): r is T => r !== undefined);
}

const htmlOk = (row: CdxRow) => row.statuscode === "200" && row.mimetype.startsWith("text/html");

/**
 * Every read settled before deciding: with Promise.all, the first failure returns while the other
 * read is still in flight (retrying), and it would land after the module ended.
 */
async function settled<T>(reads: readonly Promise<T>[]): Promise<T[]> {
  const results = await Promise.allSettled(reads);
  const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failed !== undefined) throw failed.reason;
  return results.map(r => (r as PromiseFulfilledResult<T>).value);
}

export type LinksRead = {
  /** The creator's links (website, X, Telegram), for the token. */
  links: TokenFact["links"];
  readAt: string;
  coverage: Coverage[];
  sourceReads: SourceRead[];
};

/** The creator's links, from the metadata JSON the onchain metadata points to. One small read. */
export async function readLinks(r: ReadContext, metadataUri: string | null): Promise<LinksRead> {
  const now = iso(r.now());
  if (r.metadata === undefined || metadataUri === null) {
    return {
      links: {},
      readAt: now,
      coverage: [{ module: "social", source: SOURCE.metadata, what: "links to X", outcome: "nothing", from: null, to: null, detail: metadataUri === null ? "the token's metadata names no off-chain JSON" : "no metadata reader in this deployment", read_at: now }],
      sourceReads: [],
    };
  }
  try {
    const answer = await r.metadata.read(metadataUri, r.ctx, r.signal);
    const clean = (v: string | undefined) => (v === undefined || v.trim() === "" ? undefined : v.trim());
    const website = clean(answer.data.website);
    const x = clean(answer.data.twitter);
    const telegram = clean(answer.data.telegram);
    return {
      links: { ...(website === undefined ? {} : { website }), ...(x === undefined ? {} : { x }), ...(telegram === undefined ? {} : { telegram }) },
      readAt: iso(answer.raw.fetchedAt),
      coverage: [],
      sourceReads: [],
    };
  } catch (error) {
    return {
      links: {},
      readAt: now,
      coverage: [{ module: "social", source: SOURCE.metadata, what: "links to X", outcome: "failed", from: null, to: null, detail: "the token's off-chain metadata could not be read", read_at: now }],
      /*
       * One outcome and one detail whatever happened (a refused address, a timeout, a 404): the URI is
       * the token creator's, and telling them apart would turn the gap into a port scanner (hardening B8).
       */
      sourceReads: [{ ...failedRead(r, "social", "the token's off-chain metadata (its links)", error), outcome: "error", detail: "the token's off-chain metadata could not be read" }],
    };
  }
}

export async function readSocial(r: ReadContext, token: TokenFact, linksRead: LinksRead, options: SocialOptions): Promise<SocialRead> {
  const coverage: Coverage[] = [...linksRead.coverage];
  const sourceReads: SourceRead[] = [...linksRead.sourceReads];
  const now = () => iso(r.now());
  const cover = (entry: Omit<Coverage, "module" | "read_at">) => coverage.push({ module: "social", read_at: now(), ...entry });
  const links = linksRead.links;
  /*
   * Every archive and X request ends at the module's time limit, a request in flight included: a
   * listing that hangs (seen live: 47 and 59 s with retries) would otherwise hold the module past it.
   */
  const remaining = options.deadline - r.now().getTime();
  const timeLimit = Number.isFinite(remaining) ? AbortSignal.timeout(Math.max(0, remaining)) : undefined;
  const signal = timeLimit === undefined ? r.signal : AbortSignal.any([...(r.signal === undefined ? [] : [r.signal]), timeLimit]);

  /* The X API and archive.today: said, every time, whether and why they were read. */
  if (r.x === undefined || !r.x.enabled) {
    cover({ source: SOURCE.x, what: "Mentions of the mint, the pinned post and renames by account ID are not in this module.", outcome: "not_queried", from: null, to: null, detail: r.x?.offReason ?? "no X API client in this deployment" });
  }
  cover({
    source: "archive-today",
    what: "Its captures are not in this module.",
    outcome: "not_queried",
    from: null,
    to: null,
    detail: "not integrated: it offers no API and its terms could not be read, see ADR 0019",
  });
  /* X on, but no account to read there (the metadata could not be read, or links none): said too. */
  const xIdle = (why: string) => {
    if (r.x?.enabled === true) cover({ source: SOURCE.x, what: "Nothing was read on X for this token.", outcome: "not_queried", from: null, to: null, detail: why });
  };
  if (linksRead.sourceReads.length > 0 || linksRead.coverage.length > 0) {
    xIdle("the token's metadata could not be read, so no account is linked");
    return { social: null, link: null, coverage, sourceReads, links };
  }
  const x = links.x;
  const metadataReadAt = linksRead.readAt;
  const parsed = x === undefined ? null : parseXLink(x);
  cover({
    source: SOURCE.metadata,
    what: "links to X",
    outcome: parsed === null ? "nothing" : "answered",
    from: null,
    to: null,
    detail: parsed === null ? "the token's metadata links no X account or post" : parsed.kind === "account" ? `links the account @${parsed.handle ?? ""}` : parsed.kind === "post" ? `links a post by @${parsed.handle ?? ""}, not an account` : "links something on X that is not an account or a post",
  });
  if (parsed === null) {
    xIdle("the token's metadata links no X account");
    return { social: null, link: null, coverage, sourceReads, links };
  }
  if (parsed.kind !== "account") xIdle("the token's metadata links no X account, only a post or another page");
  if (r.wayback === undefined) {
    cover({ source: SOURCE.wayback, what: "Archive captures are not in this module.", outcome: "not_queried", from: null, to: null, detail: "the Wayback Machine is off in this deployment until its terms allow this use" });
    return { social: null, link: { kind: parsed.kind, url: parsed.url, captures: [], source: SOURCE.metadata, read_at: metadataReadAt }, coverage, sourceReads, links };
  }
  const wayback = r.wayback;
  /*
   * Past the time limit: the limit's own timer fired, or the clock says so. The timer runs on a
   * monotonic clock and can fire a moment before the wall clock reaches the deadline; asking the clock
   * alone then blamed the archive for a read the limit had cut (seen on CI).
   */
  const late = () => timeLimit?.aborted === true || r.now().getTime() >= options.deadline;
  const capture = async (row: CdxRow): Promise<CaptureExtract | null> => {
    if (late()) return null;
    try {
      return (await wayback.capture(row.timestamp, row.original, r.ctx, signal)).data;
    } catch {
      return null;
    }
  };

  /* A linked post: its captures, and its text if one carries it. No account is tied by it. */
  if (parsed.kind !== "account" || parsed.handle === undefined) {
    const link: SocialLink = {
      kind: parsed.kind,
      url: parsed.url,
      ...(parsed.handle === undefined ? {} : { handle: parsed.handle }),
      ...(parsed.post_id === undefined ? {} : { post_id: parsed.post_id }),
      captures: [],
      source: SOURCE.metadata,
      read_at: metadataReadAt,
    };
    if (parsed.kind === "post" && parsed.handle !== undefined && parsed.post_id !== undefined) {
      try {
        const rows = (
          await settled(
            [`x.com/${parsed.handle}/status/${parsed.post_id}`, `twitter.com/${parsed.handle}/status/${parsed.post_id}`].map(url =>
              wayback.cdx({ url, limit: options.cdxLimit }, r.ctx, signal).then(a => a.data),
            ),
          )
        ).flat().sort((a, b) => a.timestamp.localeCompare(b.timestamp));
        const first = rows.find(htmlOk);
        const extract = first === undefined ? null : await capture(first);
        link.captures = rows.map(row => ({
          archive: SOURCE.wayback,
          captured_at: cdxInstant(row.timestamp),
          capture_url: WaybackClient.replayUrl(row.timestamp, row.original),
          status: row.statuscode,
          ...(row === first && extract !== null && extract.description !== null ? { text: extract.description } : {}),
        }));
        cover({
          source: SOURCE.wayback,
          what: rows.length === 0 ? "captures of the linked post" : "captures of the linked post",
          outcome: rows.length === 0 ? "nothing" : "answered",
          from: rows[0] === undefined ? null : cdxInstant(rows[0].timestamp),
          to: rows.at(-1) === undefined ? null : cdxInstant(rows.at(-1)?.timestamp ?? ""),
          count: rows.length,
          detail: rows.length === 0 ? "no capture of the linked post" : `${rows.length} capture${rows.length === 1 ? "" : "s"} of the linked post`,
        });
      } catch (error) {
        sourceReads.push(failedRead(r, "social", "captures of the linked post", error));
        cover({ source: SOURCE.wayback, what: "captures of the linked post", outcome: "failed", from: null, to: null, detail: late() ? "the archive did not answer within the module's time limit" : "the archive did not answer" });
      }
    }
    return { social: null, link, coverage, sourceReads, links };
  }

  /* 2. A linked account: its profile captures and its captured posts, listed at once. */
  const handle = parsed.handle;
  const link: SocialLink = { kind: "account", url: parsed.url, handle, captures: [], source: SOURCE.metadata, read_at: metadataReadAt };
  const since = cdxTimestamp(new Date(Date.parse(token.created_at) - 7 * 86_400_000).toISOString());
  const list = (url: string, extra: { matchType?: "prefix"; from?: string; collapse?: string } = {}) =>
    wayback.cdx({ url, limit: options.cdxLimit, ...extra }, r.ctx, signal).then(a => a.data);
  const profiles: ProfileState[] = [];
  const posts: PostFact[] = [];
  let profileRows: CdxRow[] = [];
  let postRows: CdxRow[] = [];
  let profilesFailed = false;
  let postsFailed = false;
  let profilesRead = 0;
  let postsRead = 0;
  let postsWithoutText = 0;
  const byPost = new Map<string, CdxRow>();

  /* Profile captures, spread over time: usernames, names, bios, the numeric id when a page has it. */
  const profileFlow = async () => {
    try {
      profileRows = (await settled([list(`x.com/${handle}`), list(`twitter.com/${handle}`)])).flat().sort((a, b) => a.timestamp.localeCompare(b.timestamp));
    } catch (error) {
      profilesFailed = true;
      sourceReads.push(failedRead(r, "social", "profile captures", error));
      return;
    }
    const distinct = profileRows.filter(htmlOk).filter((row, i, all) => all.findIndex(o => o.digest === row.digest) === i);
    await pool(spread(distinct, options.profileReads), 2, async row => {
      const extract = await capture(row);
      if (extract === null) return;
      profilesRead += 1;
      const title = parseProfileTitle(extract.title);
      if (title === null) return;
      const id = extract.account_ids.length === 1 ? extract.account_ids[0] : undefined;
      profiles.push({
        observed_at: cdxInstant(row.timestamp),
        username: title.handle,
        ...(title.display === "" ? {} : { display_name: title.display }),
        ...(extract.description === null || extract.description === "" ? {} : { bio: extract.description }),
        ...(id === undefined ? {} : { account_id: id }),
        capture_url: WaybackClient.replayUrl(row.timestamp, row.original),
        source: SOURCE.wayback,
        read_at: now(),
      });
    });
  };

  /* Posts captured since a week before the create: the closest to it are read; only one that names the token is kept. */
  const postFlow = async () => {
    try {
      /* Without collapse: with it the archive answered 503 or took 40 s (seen live); duplicates are dropped here. */
      const prefix = { matchType: "prefix" as const, from: since };
      postRows = (await settled([list(`x.com/${handle}/status/`, prefix), list(`twitter.com/${handle}/status/`, prefix)])).flat();
    } catch (error) {
      postsFailed = true;
      sourceReads.push(failedRead(r, "social", "captured posts", error));
      return;
    }
    for (const row of postRows) {
      const id = /\/status(?:es)?\/(\d+)/.exec(row.original)?.[1];
      if (id !== undefined && htmlOk(row) && !byPost.has(id)) byPost.set(id, row);
    }
    const created = Date.parse(token.created_at);
    const nearest = [...byPost.entries()]
      .filter(([id]) => (snowflakeTime(id) ?? "") >= cdxInstant(since))
      .sort(([a], [b]) => Math.abs(Date.parse(snowflakeTime(a) ?? "") - created) - Math.abs(Date.parse(snowflakeTime(b) ?? "") - created))
      .slice(0, options.postReads);
    await pool(nearest, 2, async ([postId, row]) => {
      const extract = await capture(row);
      if (extract === null) return;
      postsRead += 1;
      const text = extract.description;
      if (text === null || text === "" || extract.missing) {
        postsWithoutText += 1;
        return;
      }
      if (!mentionsToken(text, token.mint, token.symbol)) return;
      /* Only for a post that names the token: does a later capture of the same URL no longer show it? */
      let later: PostFact["later_capture"];
      if (!late()) {
        const history = await list(row.original.replace(/^https?:\/\//, "").replace(/\?.*$/, "")).catch(() => [] as CdxRow[]);
        for (const next of history.filter(h => h.timestamp > row.timestamp).sort((a, b) => a.timestamp.localeCompare(b.timestamp))) {
          if (next.statuscode === "404") {
            later = { archive: SOURCE.wayback, capture_url: WaybackClient.replayUrl(next.timestamp, next.original), captured_at: cdxInstant(next.timestamp), result: "HTTP 404" };
            break;
          }
          if (htmlOk(next) && !late()) {
            const again = await capture(next);
            if (again?.missing === true) {
              later = { archive: SOURCE.wayback, capture_url: WaybackClient.replayUrl(next.timestamp, next.original), captured_at: cdxInstant(next.timestamp), result: "the page says the post does not exist" };
              break;
            }
          }
        }
      }
      posts.push({
        post_id: postId,
        created_at: snowflakeTime(postId) ?? cdxInstant(row.timestamp),
        text,
        mentions: text.includes(token.mint) ? [token.mint] : [],
        claims: [],
        pinned: false,
        state: later === undefined ? "captured" : "missing_later",
        delete_event_at: null,
        ...(later === undefined ? {} : { later_capture: later }),
        capture: { archive: SOURCE.wayback, capture_url: WaybackClient.replayUrl(row.timestamp, row.original), captured_at: cdxInstant(row.timestamp), post_url: `https://x.com/${handle}/status/${postId}` },
        last_check: null,
        source: SOURCE.wayback,
        read_at: now(),
      });
    });
  };
  /* The X API, when on: the account today (stable id, pinned post) and how many posts name the mint. */
  /* Set by xFlow: declared with `as` so the closure's assignments are not narrowed away. */
  let xUser = undefined as XUser | undefined;
  let xPinned = undefined as XPost | undefined;
  let mentions = null as SocialFacts["mentions"];
  const xFlow = async () => {
    const xc = r.x;
    if (xc === undefined || !xc.enabled) return;
    const from = iso(new Date(Date.parse(token.created_at) - 7 * 86_400_000));
    const [user, counted] = await Promise.allSettled([xc.userByUsername(handle, r.ctx, signal), xc.countMint(token.mint, from, r.ctx, signal)]);
    if (user.status === "fulfilled") {
      const readAt = iso(user.value.raw.fetchedAt);
      xUser = user.value.data.data;
      if (xUser === undefined) {
        cover({ source: SOURCE.x, what: `the account under @${handle} today`, outcome: "answered", from: readAt, to: readAt, count: 0, detail: `X answers no account under @${handle} today, and does not say why` });
      } else {
        const u = xUser;
        xPinned = user.value.data.includes?.tweets?.find(t => t.id === u.pinned_tweet_id);
        profiles.push({
          observed_at: readAt,
          username: u.username,
          ...(u.name === undefined || u.name === "" ? {} : { display_name: u.name }),
          ...(u.description === undefined || u.description === "" ? {} : { bio: u.description }),
          ...(u.url === undefined || u.url === "" ? {} : { link: u.url }),
          account_id: u.id,
          source: SOURCE.x,
          read_at: readAt,
        });
        const pinnedNames = xPinned !== undefined && mentionsToken(xPinned.text, token.mint, token.symbol);
        cover({
          source: SOURCE.x,
          what: `the account under @${handle} today (numeric ID, name, bio, pinned post)`,
          outcome: "answered",
          from: readAt,
          to: readAt,
          count: 1,
          detail: `account ID ${u.id}${u.username === handle ? "" : `, now @${u.username}`}; ${xPinned === undefined ? "no pinned post" : pinnedNames ? "its pinned post names the token" : "its pinned post does not name the token"}`,
        });
      }
    } else {
      sourceReads.push(failedRead(r, "social", "the account on X", user.reason));
      cover({ source: SOURCE.x, what: `the account under @${handle} today`, outcome: "failed", from: null, to: null, detail: "the X API did not answer" });
    }
    if (counted.status === "fulfilled") {
      const readAt = iso(counted.value.raw.fetchedAt);
      const total = counted.value.data.meta.total_tweet_count;
      mentions = { count: total, source: SOURCE.x, read_at: readAt };
      cover({ source: SOURCE.x, what: `posts that name the mint since ${from.slice(0, 10)}`, outcome: "answered", from, to: readAt, count: total, detail: `${total} published post${total === 1 ? "" : "s"} name the mint; X counts only posts still published` });
    } else {
      sourceReads.push(failedRead(r, "social", "mentions of the mint on X", counted.reason));
      cover({ source: SOURCE.x, what: `posts that name the mint since ${from.slice(0, 10)}`, outcome: "failed", from: null, to: null, detail: "the X API did not answer" });
    }
    cover({
      source: SOURCE.x,
      what: "The texts of posts that name the mint, as X shows them today, are not in this module.",
      outcome: "not_queried",
      from: null,
      to: null,
      detail: "only their count is read on X; a post's text is shown from an archive capture, its evidence",
    });
  };
  await Promise.all([profileFlow(), postFlow(), xFlow()]);
  /* The pinned post, when it names the token: a second tie; if a capture also shows it, X says it is still up. */
  const pinned = xPinned;
  const pinnedNamesToken = pinned !== undefined && mentionsToken(pinned.text, token.mint, token.symbol);
  if (pinned !== undefined && pinnedNamesToken) {
    const readAt = mentions?.read_at ?? now();
    const captured = posts.find(p => p.post_id === pinned.id);
    const lastCheck = { at: readAt, result: "pinned on the account (X API)" };
    if (captured !== undefined) {
      captured.pinned = true;
      captured.state = "online";
      captured.last_check = lastCheck;
      delete captured.later_capture;
    } else {
      posts.push({
        post_id: pinned.id,
        created_at: pinned.created_at ?? snowflakeTime(pinned.id) ?? readAt,
        text: pinned.text,
        mentions: pinned.text.includes(token.mint) ? [token.mint] : [],
        claims: [],
        pinned: true,
        state: "online",
        delete_event_at: null,
        capture: null,
        last_check: lastCheck,
        source: SOURCE.x,
        read_at: readAt,
      });
    }
  }
  profiles.sort((a, b) => a.observed_at.localeCompare(b.observed_at));
  posts.sort((a, b) => a.created_at.localeCompare(b.created_at));

  const all = [...profileRows, ...postRows].sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  const first = all[0];
  const last = all.at(-1);
  const noAnswer = `the archive did not answer${late() ? " within the module's time limit" : ""}`;
  /* "nothing" only when the archive answered with no capture: a listing that failed is not an empty archive. */
  cover({
    source: SOURCE.wayback,
    what: `captures of @${handle}'s profile and of its posts since ${cdxInstant(since).slice(0, 10)}`,
    outcome: all.length > 0 ? "answered" : profilesFailed || postsFailed ? "failed" : "nothing",
    from: first === undefined ? null : cdxInstant(first.timestamp),
    to: last === undefined ? null : cdxInstant(last.timestamp),
    count: all.length,
    detail: [
      profilesFailed ? `profile captures not listed (${noAnswer})` : `${profileRows.length} profile capture${profileRows.length === 1 ? "" : "s"}, ${profilesRead} read`,
      postsFailed ? `captured posts not listed (${noAnswer})` : `${byPost.size} post${byPost.size === 1 ? "" : "s"} captured since ${cdxInstant(since).slice(0, 10)}, ${postsRead} read`,
      ...(postsWithoutText > 0 ? [`${postsWithoutText} of them without the post's text in the capture`] : []),
      ...(late() ? ["reading stopped at the module's time limit"] : []),
    ].join("; "),
  });

  const ids = [...new Set(profiles.map(p => p.account_id).filter((id): id is string => id !== undefined))];
  const social: SocialFacts = {
    platform: "x",
    /*
     * X's answer today, when read, is the account's id; else one id across the captures is; several
     * mean the username changed hands (the engine says so).
     */
    account_id: xUser?.id ?? (ids.length === 0 ? null : (profiles.filter(p => p.account_id !== undefined).at(-1)?.account_id ?? null)),
    linked_by: pinnedNamesToken ? ["metadata_link", "pinned_post"] : ["metadata_link"],
    profiles,
    posts,
    captures: all.map(row => ({ archive: SOURCE.wayback, captured_at: cdxInstant(row.timestamp), capture_url: WaybackClient.replayUrl(row.timestamp, row.original) })),
    mentions,
  };
  return { social, link, coverage, sourceReads, links };
}
