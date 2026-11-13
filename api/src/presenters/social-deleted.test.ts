import { describe, expect, it } from "vitest";
import type { CaseFacts, PostFact } from "../domain/facts.js";
import { caseFacts } from "../domain/fixtures/cases-bc.js";
import { grainFacts } from "../domain/fixtures/grain.js";
import { GRAIN_SAVED_CASES, GRAIN_VIEW } from "../domain/fixtures/grain-view.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentCase } from "./index.js";

/*
 * No social answer says "deleted" about something without a capture. A post is said deleted only
 * when a capture shows it (and its deletion is known); from archives alone it is "seen in a capture"
 * or "a capture shows it, and a later capture of the same URL no longer does", with both dates.
 * Run over GRAIN, B, C and live-shaped facts built from GRAIN with archive-only posts.
 */

type Row = { accNote?: string; accEv?: string[]; gone?: boolean };

const READ_AT = "2026-10-19T14:30:00Z";
const capture = (day: string, n: number) => ({ archive: "wayback", capture_url: `https://web.archive.org/web/${day.replace(/-/g, "")}000000/https://x.com/graincoinsol/status/${n}`, captured_at: `${day}T00:00:00Z` });
const post = (n: number, state: PostFact["state"], extra: Partial<PostFact> = {}): PostFact => ({
  post_id: String(1_900_000_000_000_000_000n + BigInt(n)),
  created_at: "2026-03-12T18:00:00Z",
  text: `post ${n} about GRAIN`,
  mentions: [],
  claims: [],
  pinned: false,
  state,
  delete_event_at: null,
  capture: null,
  last_check: null,
  source: "wayback",
  read_at: READ_AT,
  ...extra,
});

/** GRAIN as live facts would have it: archive-only posts, coverage declared, no delete events. */
function liveShaped(): CaseFacts {
  const facts = structuredClone(grainFacts());
  if (facts.social === null) throw new Error("GRAIN has a social account");
  facts.social.posts = [
    post(1, "captured", { capture: { ...capture("2026-03-13", 1), post_url: "https://x.com/graincoinsol/status/1" } }),
    post(2, "missing_later", {
      capture: { ...capture("2026-03-13", 2), post_url: "https://x.com/graincoinsol/status/2" },
      later_capture: { ...capture("2026-03-20", 2), result: "HTTP 404" },
    }),
    /* Said deleted by a source, but nobody captured it: it must not be shown as deleted. */
    post(3, "deleted", { delete_event_at: "2026-03-15T00:00:00Z" }),
    post(4, "inaccessible", { last_check: { at: READ_AT, result: "HTTP 404" } }),
  ];
  facts.coverage = [{ module: "social", source: "wayback", what: "captures", outcome: "answered", from: "2026-03-13T00:00:00Z", to: "2026-03-20T00:00:00Z", count: 3, detail: "3 captures", read_at: READ_AT }];
  return facts;
}

const runs: [string, CaseFacts][] = [["GRAIN", grainFacts()], ["case B", caseFacts("B").facts], ["case C", caseFacts("C").facts], ["live-shaped", liveShaped()]];

describe("no social answer says deleted about something without a capture", () => {
  it.each(runs)("%s", (_name, facts) => {
    const analysis = analyzeCase(facts);
    const presented = presentCase({ facts, analysis, view: _name === "GRAIN" ? GRAIN_VIEW : null, saved: _name === "GRAIN" ? GRAIN_SAVED_CASES : [] });
    const social = presented.modules.social.payload;
    const captured = (alias: string) => {
      const e = analysis.evidence.find(x => x.alias === alias);
      return e?.kind === "social" && e.capture_url.startsWith("https://");
    };
    /* Timeline: a row that is gone, or whose note says deleted, cites a capture. */
    for (const row of (social["timeline"] as Row[]).filter(r => r.gone === true || /\bdeleted\b/i.test(r.accNote ?? ""))) {
      expect(row.accEv?.length, JSON.stringify(row)).toBeGreaterThan(0);
      for (const alias of row.accEv ?? []) expect(captured(alias), alias).toBe(true);
    }
    /* Everything else (account, handles, gaps, coverage) never says deleted; the fixed note speaks of the method. */
    const { timeline: _timeline, note: _note, ...rest } = social;
    expect(JSON.stringify(rest)).not.toMatch(/\bdeleted\b/i);
    /* Evidence: a post is called deleted only in evidence that is a capture. */
    for (const [alias, e] of Object.entries(presented.evidence)) if (/\bdeleted\b/i.test(e.text)) expect(captured(alias), alias).toBe(true);
  });

  it("from archives, says what the captures show, with both dates, and nothing more", () => {
    const facts = liveShaped();
    const analysis = analyzeCase(facts);
    const timeline = presentCase({ facts, analysis, view: null, saved: [] }).modules.social.payload["timeline"] as (Row & { account?: string })[];
    const notes = timeline.map(r => r.accNote).filter((n): n is string => n !== undefined);
    expect(notes).toContain("seen in an archive capture of 03-13; where it stands now is not read");
    expect(notes).toContain("a capture of 03-13 shows it; a capture of the same URL on 03-20 no longer does");
    /* The post a source calls deleted but nobody captured is not in the timeline at all. */
    expect(timeline.some(r => r.account?.includes("post 3") === true)).toBe(false);
    expect(timeline.every(r => r.gone !== true)).toBe(true);
  });
});
