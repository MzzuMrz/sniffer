# Social history module — source research

All URLs accessed **2026-11-12**. Every row/claim carries a tag:

- **[VERIFIED]** = the official page loaded on 2026-11-12 and says so, or it was observed in a live unauthenticated call made that day.
- **[INFERRED]** = deduced, or taken from a non-official source (named in the row).

No API key was used. No paid or key-gated endpoint was called. Live calls were limited to: Wayback Availability, Wayback CDX, Wayback raw captures, Wayback timemaps, one MemGator request pair, connection attempts to archive.today domains, and the public npm registry.

X docs note: `docs.x.com` serves every page as Markdown when `.md` is appended; that is how the pages below were read. The index is https://docs.x.com/llms.txt.

---

## 0. Headline findings (read first)

1. **X pricing is now pay-per-use credits, not tiers.** Official pricing page: "pay-per-usage pricing with no subscriptions". Post read $0.005, User read $0.010, Counts request $0.005 (recent) / $0.010 (all). [VERIFIED] https://docs.x.com/x-api/getting-started/pricing
2. **Full-archive search and full-archive counts are available to pay-per-use** (not only Enterprise). [VERIFIED] https://docs.x.com/x-api/posts/search/introduction
3. **The official API has no username-history endpoint or field**, but the **X Activity API (XAA)** delivers `profile.update.handle`, `.bio`, `.screenname` (display name), `.url` events with `before`/`after` values, and `post.create` / `post.delete`, for any public account by `user_id`, with an app-only bearer token. This covers *forward* watching officially; it gives nothing about the past. [VERIFIED] https://docs.x.com/x-api/activity/introduction
4. **Terms conflict with the product as described.** The Developer Agreement (last updated 2026-04-27) forbids, without X's written approval, using X Content for "investigating or tracking X users or X Content", and requires deleting stored content that was deleted on X. Showing deleted posts and watching accounts both touch these clauses. This needs a decision by the owner/legal before build; details in section 1.4. [VERIFIED] https://docs.x.com/developer-terms/agreement
5. **Wayback captures of profiles are usable but uneven.** For one well-known public account: 15,091 CDX rows under `twitter.com/<user>` (2008–2026) and 675 under `x.com/<user>` (2024–2026). 2012–2020 captures contain the numeric user id and bio in HTML; a 2024 x.com capture is a 3.6 KB shell with only meta tags (bio present, id absent); a 2025 capture is an error page; a 2026 capture has bio + id (via banner URL). [VERIFIED] live calls, section 2.4
6. **archive.today could not be reached at all** from this environment (TCP timeouts on archive.ph / archive.is / archive.today). No official API documentation was found. [VERIFIED as "did not load"]
7. **The Memento Time Travel aggregator is discontinued** (DNS NXDOMAIN; the project's own About page says the service ran 2015–2025). [VERIFIED] https://mementoweb.org/about/

---

## 1. X API (official)

### 1.1 Access model and prices

| Item | What the official page says | Source | Tag |
|---|---|---|---|
| Pricing model | "The X API uses **pay-per-usage** pricing. No subscriptions—pay only for what you use." Credits bought upfront in the Developer Console (console.x.com), deducted per request. No contracts or minimum spend. | https://docs.x.com/x-api/getting-started/pricing | [VERIFIED] |
| Posts: Read | $0.005 per resource returned | same | [VERIFIED] |
| User: Read | $0.010 per resource returned | same | [VERIFIED] |
| Profile Update: Read | $0.005 per resource | same | [VERIFIED] |
| Counts: Recent | $0.005 per **request** | same (listed in the "Write operations / charged per request" table) | [VERIFIED] |
| Counts: All | $0.010 per **request** | same | [VERIFIED] |
| XAA events | `post.create` $0.005; `post.delete` **not billed**; `profile.update.*` $0.005; billed once per event, deduplicated in the 24h UTC window | same ("Webhook events" table) | [VERIFIED] |
| Deduplication | Same resource requested again in the same **UTC day** is not charged again; "soft guarantee". | same | [VERIFIED] |
| Failed/empty requests | "Only successful responses that return data are billed." | https://docs.x.com/x-api/fundamentals/post-cap | [VERIFIED] |
| Monthly cap | Pay-per-use capped at **3 million Post reads per monthly billing cycle**; above that → Enterprise. | https://docs.x.com/x-api/getting-started/pricing | [VERIFIED] |
| Owned Reads | $0.001/resource, only for the app owner's own data — **not applicable** to third-party accounts. | same | [VERIFIED] |
| Free credits | One-time $20 after first credit purchase with an eligible card + match of first auto-recharge up to $50; expire 3 months after grant. | https://docs.x.com/x-api/getting-started/free-credits | [VERIFIED] |
| Spending limit | Configurable max spend per billing cycle; requests blocked when reached. Balance can go slightly negative. | https://docs.x.com/x-api/getting-started/pricing | [VERIFIED] |
| "Prices are subject to change" | Current rates "always available in the Developer Console and on developer.x.com/#pricing". | same | [VERIFIED] |
| Free tier (legacy) | No current Free tier limits are published in the docs. Changelog 2026-02-06: "Recently active Legacy Free tier users receive a one-time $10 voucher"; "Public Utility Apps continue to receive free scaled access". Guidelines still say "free tier is non-commercial only". | https://docs.x.com/changelog , https://docs.x.com/developer-guidelines | [VERIFIED] (that the text exists); current free limits: **NOT FOUND** |
| Basic / Pro (legacy subscriptions) | Changelog 2026-02-06: "Basic and Pro plans remain available, and existing subscribers can opt in to Pay-Per-Use." Prices and read caps for Basic/Pro: **NOT FOUND** on any official page that loaded. The current pricing page says "no subscriptions". | https://docs.x.com/changelog | [VERIFIED] (statement) / prices NOT FOUND |
| Enterprise | Custom pricing and custom rate limits via sales form; price **NOT FOUND** (not published). | https://docs.x.com/x-api/fundamentals/rate-limits , https://docs.x.com/x-api/fundamentals/post-cap | [VERIFIED] (no public price) |
| Who pay-per-use is for | Agreement III.L: "Pay-Per-Use access … is designed for hobbyists, commercial prototyping, initial development, early-stage X product integrations, and supporting applications with a limited number of end-users. If you use the X API beyond this scope, then you must apply (or already subscribe to) an Enterprise plan". | https://docs.x.com/developer-terms/agreement | [VERIFIED] |

PAGE DID NOT LOAD: https://developer.x.com/ (returns a 12 KB JavaScript shell; the `#pricing` section is not in the HTML). PAGE DID NOT LOAD: https://developer.x.com/en/products/x-api (redirects to a docs.x.com 404).

### 1.2 Endpoints

Auth for every row: OAuth 2.0 **app-only Bearer token** is accepted (the OpenAPI `security` block lists `BearerToken`), unless stated. Rate limits are per 15 minutes, "Per App" column (bearer token). Source for all limits: https://docs.x.com/x-api/fundamentals/rate-limits [VERIFIED].

| Endpoint | Auth | Cost | Limits | Fields returned + exact meaning | Where it stops | Terms on storing/displaying | Source URL | Tag |
|---|---|---|---|---|---|---|---|---|
| `GET /2/users/by/username/{username}` | Bearer | $0.010 per user returned | 300/15min per app; 900/15min per user | Default: `id` ("The unique identifier of this user", string), `name` (display name, "Not necessarily a person's name"), `username` ("screen name, handle… Usernames are unique but **subject to change**"). Optional via `user.fields`: `created_at` (UTC account creation), `description` (bio), `entities` (parsed urls/hashtags/mentions/cashtags of bio and url, with `expanded_url`), `url` (profile URL, a t.co link), `location` (free text), `profile_image_url`, `profile_banner_url`, `protected`, `public_metrics` (followers/following/tweet/listed counts), `verified`, `verified_type`, `is_identity_verified`, `parody`, `subscription_type`, `withheld`. Expansions: `pinned_post_id`, `most_recent_post_id`, `affiliation`. | Current state only. **No previous usernames, no rename count, no bio history.** Unknown username → `errors[]` "Could not find user with username". Lookup by an *old* handle returns whoever holds it now (or not found) — it does not resolve to the renamed account. | See 1.4: must be kept current; delete within 24h on request; no off-X matching without consent. | https://docs.x.com/x-api/users/get-user-by-username , https://docs.x.com/x-api/fundamentals/data-dictionary , https://docs.x.com/x-api/users/lookup/quickstart | [VERIFIED]; "old handle returns the new holder" is [INFERRED] from the "unique but subject to change" wording |
| `GET /2/users/{id}` and `GET /2/users?ids=` (≤100 ids) | Bearer | $0.010 per user returned | 300/15min per app each | Same user object. The numeric `id` is the stable key; use it for all re-checks. | Same as above. | Same. | https://docs.x.com/x-api/users/get-user-by-id , https://docs.x.com/x-api/users/lookup/quickstart | [VERIFIED] |
| `GET /2/users/{id}/tweets` (user timeline) | Bearer | $0.005 per post returned | 10,000/15min per app; `max_results` 5–100 | Post objects (`id`, `text`, `edit_history_tweet_ids` by default; `created_at`, `entities`, `public_metrics`, `referenced_tweets`… via `tweet.fields`). Params: `since_id`, `until_id`, `start_time`, `end_time` (must be ≥ 2010-11-06), `exclude=replies,retweets`, `pagination_token`. | "Up to **3,200 most recent Posts**". Deleted posts are not in it. | Same. | https://docs.x.com/x-api/users/get-posts , https://docs.x.com/x-api/posts/timelines/introduction | [VERIFIED] |
| `GET /2/tweets/search/recent` | Bearer | $0.005 per post returned | 450/15min per app; 10 default / 100 max results; query ≤ 512 chars | Post objects + `includes` + `meta{newest_id, oldest_id, result_count, next_token}`. | **Last 7 days only** ("Must be within the last 7 days"). "Available to all developers." Since 2026-05-04 retweets are no longer returned for keyword queries. | Same. | https://docs.x.com/x-api/posts/search-recent-posts , https://docs.x.com/x-api/posts/search/introduction , https://docs.x.com/changelog | [VERIFIED] |
| `GET /2/tweets/search/all` | Bearer | $0.005 per post returned | 1/sec and 300/15min per app; 10 default / **500 max** results; query ≤ 1,024 chars | Same envelope as recent search. | "Complete Post archive dating back to March 2006." **Default window = last 30 days** unless `start_time`/`end_time` are set. Access: "Pay-per-use, Enterprise". Deleted posts are not documented as returned (see 5c). | Same. | https://docs.x.com/x-api/posts/search-all-posts , https://docs.x.com/x-api/posts/search/introduction , https://docs.x.com/x-api/posts/search/quickstart/full-archive-search | [VERIFIED] |
| `GET /2/tweets/counts/recent` | Bearer **only** (no user-context column) | $0.005 per request | 300/15min per app; query ≤ 512 | `data[]{start, end, tweet_count}` buckets + `meta.total_tweet_count`; `granularity` = minute / hour (default) / day. | Last 7 days. | Aggregates only. | https://docs.x.com/x-api/posts/counts/introduction , https://docs.x.com/x-api/posts/get-count-of-recent-posts | [VERIFIED] |
| `GET /2/tweets/counts/all` | Bearer only | $0.010 per request | 300/15min per app; query ≤ 1,024 | Same shape. | March 2006 → now; default window last 30 days; **paginates at 31 days per response** (day granularity = 31 buckets/page). "Counts may not exactly match search results. Search endpoints apply additional compliance filtering that counts endpoints do not perform." | Aggregates only. | https://docs.x.com/x-api/posts/counts/introduction , https://docs.x.com/x-api/posts/counts/quickstart/full-archive-tweet-counts | [VERIFIED] |
| XAA `POST /2/activity/subscriptions` | Bearer for public events | Subscription call itself: no price listed | 500/15min; **max 1,500 subscriptions on "Self-serve"**, 75,000 Enterprise | Body `{event_type, filter:{user_id}, tag?, webhook_id?, expires_at?}` → `subscription_id`, `created_at`, `updated_at`. One subscription = one event type for one user. | No backfill: events only from subscription time. | Same as all X Content. | https://docs.x.com/x-api/activity/introduction , https://docs.x.com/x-api/activity/quickstart | [VERIFIED] |
| XAA delivery: `GET /2/activity/stream` (persistent HTTP) or webhook | Bearer | Per event: `profile.update.*` $0.005, `post.create` $0.005, `post.delete` free | Stream connect 450/15min; **2 connections**; webhooks CRUD 450/15min | Envelope `data{event_uuid, created_at, filter{user_id}, event_type, tag, payload, includes}`. Profile events: `payload{before, after}` — `profile.update.handle` (@handle), `.screenname` (display name), `.bio`, `.url` (t.co link), `.geo`, `.profile_picture`, `.banner_picture`, `.verified_badge`, `.affiliate_badge`. `post.create`: payload is a full Post object. `post.delete`: payload `{id, author_id}` only (no text). | Public accounts only: "Posts from protected accounts are not delivered". No delivery guarantee or replay for XAA is stated on the pages read; the payload page notes "Field availability can vary". | Same. | https://docs.x.com/x-api/activity/introduction , https://docs.x.com/x-api/activity/event-payloads , https://docs.x.com/x-api/getting-started/pricing | [VERIFIED] |
| Batch compliance `POST /2/compliance/jobs` (+ upload/download URLs) | Bearer | No price listed on the pricing page (**NOT FOUND**) | 150/15min | Upload Post IDs or user IDs; result per ID: `action` + `reason` — posts: `delete/deleted`, `delete/protected`, `delete/deactivated`, `delete/suspended`, `rehydrate/tweet_edited`, `scrub_geo/geo_scrubbed`; users: `delete` with `deleted/protected/deactivated/suspended`. | Tells you a stored ID is now gone and why; does not return content. | It exists so that stored copies are deleted. | https://docs.x.com/x-api/compliance/batch-compliance/introduction | [VERIFIED] |
| Compliance streams (post / user) | — | Enterprise | — | Events incl. `delete`, `tweet_edit`, `user_delete`, `user_suspend`, `user_profile_modification` | "available with Enterprise access" | — | https://docs.x.com/x-api/compliance/streams/introduction | [VERIFIED] |
| `GET /2/usage/tweets` | Bearer | — | 50/15min | Daily post consumption counts (for budget tracking). | — | — | https://docs.x.com/x-api/getting-started/pricing | [VERIFIED] |

Query operators relevant to "posts mentioning a mint" (source https://docs.x.com/x-api/posts/search/integrate/operators [VERIFIED]):

- keyword: "Matches a keyword within the Post body (**tokenized match**)"; `"exact phrase"`; `from:` ("Matches Posts from a specific user"); `url:` ("Tokenized match on URL (matches `url` or `expanded_url` fields)"); `-is:retweet`, `is:reply`, `has:links`; all operators case-insensitive (https://docs.x.com/x-api/posts/search/integrate/build-a-query).
- A base58 mint address has no punctuation, so it should behave as a single token for keyword match, and should also match inside an expanded link via `url:`. **[INFERRED]** — the docs do not describe tokenization of long alphanumeric strings; needs one paid test query.
- `from:` with a numeric user id: shown as `from:xdevelopers or from:123456` on the PowerStream operators page (https://docs.x.com/x-api/powerstream/operators), not on the Search operators page. **[INFERRED]** for search.

### 1.3 What the API does not expose

| Question | Answer | Source | Tag |
|---|---|---|---|
| Username (rename) history of an account | No field on the User object and no endpoint. The 445-entry X API v2 docs index has no username/handle history page; the User object lists only the current `username`. | https://docs.x.com/x-api/llms.txt , https://docs.x.com/x-api/fundamentals/data-dictionary | [VERIFIED] (by absence in the official index and object reference) |
| Bio / name / link history | Same: current values only. Forward changes available through XAA `profile.update.*` (before/after). | https://docs.x.com/x-api/activity/event-payloads | [VERIFIED] |
| Deleted posts (content) | Not exposed. Error table: 404 = "Resource doesn't exist or has been deleted"; multi-ID lookups return `errors[]` with `resource-not-found`. XAA `post.delete` carries only `id` + `author_id`. | https://docs.x.com/x-api/fundamentals/response-codes-and-errors , https://docs.x.com/x-api/activity/event-payloads | [VERIFIED] |
| Edit history of a post | Exposed: `edit_history_tweet_ids` (default field) lists all versions. | https://docs.x.com/x-api/fundamentals/data-dictionary | [VERIFIED] |

Docs inconsistency to be aware of: the changelog entry of 2025-10-24 says `profile.update.screenname` fires "when a user changes their @handle", while the current introduction says `screenname` = display name and `handle` = @handle. Subscribe to both. [VERIFIED] https://docs.x.com/changelog vs https://docs.x.com/x-api/activity/introduction

### 1.4 Compliance (Developer Agreement, Policy, Guidelines, ToS)

Developer Agreement "Last Updated: April 27, 2026" — https://docs.x.com/developer-terms/agreement. Developer Policy — https://docs.x.com/developer-terms/policy. Restricted uses — https://docs.x.com/developer-terms/restricted-use-cases. Display requirements — https://docs.x.com/developer-terms/display-requirements. Guidelines summary — https://docs.x.com/developer-guidelines. X Terms of Service "Effective: October 9, 2026" — https://x.com/en/tos. All [VERIFIED] (pages loaded; quotes are verbatim).

| Topic | What the terms say | Effect on this module |
|---|---|---|
| Surveillance / tracking | Agreement VII.B: "Unless explicitly approved by X in writing, you shall not use, or knowingly display, distribute, or otherwise make X Content, or information derived from X Content, available for purpose of: (a) conducting or providing surveillance or gathering intelligence, **including but not limited to investigating or tracking X users or X Content**…". Restricted uses page adds prohibited categories: "Background checks or any form of extreme vetting", "Individual profiling". Guidelines table: "Surveillance — Profiling, tracking, or monitoring users without consent". | A case file about an account plus a "watch this account" feature is the kind of use this clause names. Whether it is permitted for token-linked project accounts is not something the docs answer. **Needs X's written approval or legal sign-off before relying on the X API for this.** |
| Sensitive categories | Never derive/infer/store about an X user: "…Negative financial status or condition…", "Alleged or actual commission of a crime". Agreement VII.B(d) includes "X Content relating to any alleged or actual commission of a crime". | The product must not label an account holder as a scammer/criminal from X data, nor store such an inference keyed to the account. Present facts (rename on date X, post deleted) without inference. |
| Deleted content | Agreement IV.B: "If X Content is deleted, gains protected status, or is otherwise suspended, withheld, modified, or removed … you will make all reasonable efforts to delete or modify that X Content (as applicable) as soon as possible, and in any case within twenty four (24) hours after a written request". Policy: "If you store X Content offline, you must keep it up to date with the current state of that content on X. Specifically, you must delete or modify any content you have if it is deleted or modified on X." and "If displayed content ceases to be available through the X API, then you must remove it from your service as soon as reasonably possible". | Post text obtained **through the X API** cannot be kept or shown after the post is deleted. A deleted post can only be evidenced by a third-party archive capture (cite the archive URL + capture time), and whether even that is acceptable alongside an X API integration is a legal question the docs do not settle. |
| Display | Unmodified text; author name, @username, avatar; timestamp linked to permalink; X logo; "View on X" allowed instead of action icons; **no iframes** (Agreement III.K "absolute"); "Use mock ups of posts that don't exist on the platform" is a listed Don't. | Render API-sourced posts per these rules or use official embeds. A deleted post reconstructed in post-like styling would look like a "mock up"; show it as an archive excerpt, not as a post card. |
| Redistribution | Max 1,500,000 Post IDs per 30 days to one entity; max 50,000 hydrated Posts/Users per recipient per day, "should not make this data publicly available". Agreement III.A(d): no redistribute/sublicense "except as expressly permitted". | Fine at one account per case; relevant if case files are exported or shared publicly in bulk. |
| Off-X matching | Linking an X account to an off-X identifier requires opt-in consent, except matches based on public data (posts, bio, display name, username) or data the user gave you. | Linking a handle to a token is driven by the token's own public metadata; linking a handle to a wallet owner or real person is not covered by this exception unless based on public data. |
| Commercial use / tier | "Commercial use — Requires appropriate paid tier; free tier is non-commercial only". Pay-per-use is for prototyping / "limited number of end-users"; beyond that → Enterprise. X "may… require a change in the access tier". | Launching to many users may trigger an Enterprise requirement (price not public). |
| AI training | Agreement III.A(k): no use "to fine-tune or train a foundation or frontier model". | Do not feed X content into model training. |
| Use-case disclosure | Policy: "you're required to disclose (and update, as applicable) your planned use of the X API and X Content". | The app description in the console must describe this use truthfully. |
| Termination | On termination: "permanently delete all Licensed Material"; guidelines say within 10 business days. | Design storage so X-API-sourced data can be purged separately from archive-sourced data. |
| Audit | Guidelines: X may audit up to once per year; keep records of X data usage. | Keep provenance per stored field. |

**What the terms say about scraping** [VERIFIED]:

- X Terms of Service (effective 2026-10-09): "You may not access the Services in any way other than through the currently available, published interfaces that we provide. For example, this means that, except as required by applicable law, you cannot scrape the Services without X's express written permission". And: "(NOTE: crawling or scraping the Services in any form, for any purpose without our prior written consent is expressly prohibited)". https://x.com/en/tos
- Liquidated damages: "for requesting, viewing, or accessing more than 1,000,000 posts … in any 24-hour period - $15,000 USD per 1,000,000 posts", applying also if "you induce or knowingly facilitate others to do so". https://x.com/en/tos
- Developer Guidelines: "App scrapes X via browser automation (not API) — **Permanent suspension**—API only"; "Non-API Automation — Browser scripting, scraping, any automation outside official API" is a prohibited activity. https://docs.x.com/developer-guidelines

---

## 2. Internet Archive — Wayback Machine

### 2.1 Endpoints

| Endpoint | Auth | Cost | Limits | Fields returned + exact meaning | Where it stops | Terms on storing/displaying | Source URL | Tag |
|---|---|---|---|---|---|---|---|---|
| Availability API `GET https://archive.org/wayback/available?url=<url>&timestamp=<1-14 digits>` (also `callback=` for JSONP) | none | free | none published | `archived_snapshots.closest{available (bool), url (replay URL), timestamp (YYYYMMDDhhmmss), status (HTTP status of the capture, string)}`; top-level `url`, `timestamp` echo. Not archived → `{"archived_snapshots":{}}`. | "just returns a single closest snapshot". No list, no count. Page marked "Updated on September, 24, 2013". | See 2.5 | https://archive.org/help/wayback_api.php ; live call | [VERIFIED] |
| CDX Server `GET https://web.archive.org/cdx/search/cdx?url=…` | none for public data | free | Max rows per query "currently set to 150000 by default" (README); no request-rate limit published (**NOT FOUND**) | One row per capture: `urlkey` (SURT-form canonical key, lower-cased, e.g. `com,twitter)/nasa`), `timestamp` (capture time, 14 digits UTC), `original` (URL as captured, keeps original case/port), `mimetype` (of the captured response; `warc/revisit` = identical-content revisit record; `unk` seen on redirects), `statuscode` (HTTP status the origin returned at capture; `-` on revisits), `digest` (hash of the payload — identical digest = identical body), `length` (compressed record size in bytes, not page size). | Lists captures; does not give content. README is titled "BETA". Heavy prefix queries are slow (44 s observed) and can fail (503 observed). | See 2.5 | https://github.com/internetarchive/wayback/tree/master/wayback-cdx-server (README) ; live calls | [VERIFIED]; meaning of `length` as compressed record size and of `unk` is [INFERRED] (README does not define each field) |
| CDX parameters | | | | `url` (required); `matchType=exact|prefix|host|domain` (or trailing `/*`, leading `*.`); `from`, `to` (1–14 digit, inclusive); `filter=[!]field:regex` (Java regex, repeatable); `collapse=field` or `field:N` (drops adjacent duplicates; `timestamp:8` = one per day, `digest` = only changed content, `urlkey` = one per URL); `limit=N` / `limit=-N` (last N); `offset`; `fl=` field list; `output=json` (array of arrays, first row = header); `showResumeKey=true` + `resumeKey=`; `showDupeCount`, `showSkipCount`, `lastSkipTimestamp`; `page=`, `pageSize=`, `showNumPages=true`; `fastLatest=true`; `gzip=false`. | Pagination API "may be slightly less up-to-date than a default non-paginated query". | | same README | [VERIFIED] |
| Raw capture `GET https://web.archive.org/web/<timestamp>id_/<url>` | none | free | none published | Body = original bytes as captured, no toolbar, no link rewriting. Headers observed: `memento-datetime` (capture time, RFC 1123), `x-archive-orig-date`, `x-archive-src` (source WARC), `link` (rel=original / timemap / timegate). | The `id_` flag is **not documented on any archive.org page found**; behaviour observed live and described by pywb docs ("`id_` (Identity): returns the original response without rewriting"). `if_` per pywb = "hint that this resource is being used as an iframe" (rewritten, no banner); observed live returning a slightly larger body than `id_` (197,557 vs 190,472 bytes). | See 2.5 | live calls ; https://pywb.readthedocs.io/en/latest/manual/rewriter.html (non-IA project docs) | Behaviour [VERIFIED] live; official documentation NOT FOUND; pywb description [INFERRED] |
| Timemap `GET https://web.archive.org/web/timemap/link/<url>` and `/timemap/json/<url>` | none | free | none published | `link`: RFC 7089 link-format text (rel=original, self with `from=`, timegate, `first memento`/`memento` with `datetime=`). `json`: same array-of-arrays as CDX. | Per-URL; single archive. | See 2.5 | live calls ; https://archive.org/help/wayback_api.php ("fully compliant with the Memento Protocol") | [VERIFIED] |
| Save Page Now 2 `POST https://web.archive.org/save` (`url=…` + options) and `GET /save/status/<job_id>`, `/save/status/user`, `/save/status/system` | archive.org S3 keys: header `Authorization: LOW <accesskey>:<secret>` ("highly preferable"), or login cookies | free | 7 captures/min authenticated, 3/min anonymous; 30,000 captures/day authenticated, 200/day anonymous; **same URL max 5 per day** (limits table; the error-code table says "captured 10 times today" — the doc contradicts itself); 5 GB/day per authenticated user; 100 GB/day per target host; page load ≤ 50 s; ≤ 3 redirects; status results kept ~1 hour | Capture → `{url, job_id}`. Status → `status` (success/pending/error), `timestamp`, `original_url` (after redirects), `duration_sec`, `resources[]`, `outlinks`, `screenshot` (if `capture_screenshot=1`), on error `status_ext` + `message`. Options: `capture_all=1` (also archive 4xx/5xx), `if_not_archived_within=<timedelta>`, `capture_screenshot=1`, `js_behavior_timeout`, `skip_first_archive=1`, `delay_wb_availability=1`, `capture_outlinks=1`. | Success of the job ≠ useful content: the target site decides what the archive's browser sees. Error codes include `error:blocked` ("target site is blocking us"), `error:too-many-requests`, `error:too-many-daily-captures`. | See 2.5 | https://docs.google.com/document/d/1Nsv52MvSjbLb2PCpHlat0gkzw0EvtSgpKHu4mk0MnrA/edit ("Save Page Now 2 Public API Docs", updated 2026-07-22) | [VERIFIED] (doc loaded); not called |

### 2.2 Rate limits and etiquette

- Official request-rate limits for the Availability API, CDX API and replay: **NOT FOUND** on archive.org/help/wayback_api.php, the CDX README, or archive.org/developers. Only SPN2 publishes numbers (above). [VERIFIED by absence on the pages read]
- Observed: CDX responses carry `x-rl: 0` and `x-ts: 200` headers (meaning not documented). A `showNumPages=true` query on a large prefix returned **HTTP 503** with an HTML body titled "Internet Archive: Temporarily Offline" — so clients must not assume JSON on non-200. [VERIFIED] live
- 429 behaviour for CDX/replay was not observed in ~20 spaced calls and is not documented officially. Community reports of temporary IP blocks after bursts exist but were not verified. [INFERRED] (ArchiveTeam wiki, https://wiki.archiveteam.org/index.php/Wayback — not read in full)
- CDX README contact for questions: wwm@archive.org. SPN2 contact for higher limits: info@archive.org. [VERIFIED]

### 2.3 Terms of use

PAGE DID NOT LOAD as text: https://archive.org/about/terms.php (live page is a JavaScript shell: "Javascript is required for this site"). The text below was read from the Wayback capture of that page dated 2024-01-01 (https://web.archive.org/web/20240101002842/https://archive.org/about/terms.php), headed "Terms of Use — 31 Dec 2014". Tag: **[INFERRED]** for "current terms" (official text, but not confirmed to be the live version today).

- "Access to the Archive's Collections is provided at no cost to you and is granted for **scholarship and research purposes only**."
- "you certify that your use of any part of the Archive's Collections will be limited to noninfringing or fair use under copyright law."
- You agree "(a) not to violate anyone's rights of privacy… (d) **not to collect or store personal data about anyone**…".
- "You agree not to interfere with the work of other users or Archive personnel, servers, or resources."
- The Archive does not "guarantee or warrant that the content available in the Collections is accurate, complete, noninfringing"; content may be removed at an author's/publisher's request "without notice".
- Request to cite the Archive in publications.
- Nothing in that text specifically addresses automated API access or rate limits.

Consequences: commercial use is not clearly licensed ("scholarship and research purposes only"); storing profile data of individuals pulled from the archive sits against clause (d); a capture can disappear later (removal on request), so the product should store the capture URL, timestamp and digest at the time of citation and treat later 404s as "capture withdrawn".

### 2.4 Are X/Twitter pages captured usefully? (live test, one well-known public account)

All [VERIFIED] by live unauthenticated calls on 2026-11-12. Query: `https://web.archive.org/cdx/search/cdx?url=<host>/nasa&fl=timestamp,statuscode,mimetype,length&gzip=false`.

| Measure | `twitter.com/<user>` | `x.com/<user>` |
|---|---|---|
| CDX rows (exact URL, case-insensitive key) | 15,091 | 675 |
| Rows by year | 2008:47, 2009:112, 2010:329, 2011:242, 2012:264, 2013:288, 2014:439, 2015:343, 2016:264, 2017:707, 2018:1058, 2019:1471, 2020:2133, 2021:2324, 2022:2061, 2023:1357, 2024:891, 2025:669, 2026:92 | 2023:123, 2024:263, 2025:190, 2026:99 |
| Status / mimetype mix | 12,715 × `200 text/html`; 1,138 × `301 unk`; 696 × `- warc/revisit`; 141 × `302 text/html`; 114 × `302 text/plain`; 58 × `200 application/xhtml+xml`; 46 × `301 text/plain`; 44 × `301 text/html`; 27 × `520 text/plain`; 27 × `400 text/html`; 22 × `404 text/html`; 18 × `429 text/html` | 436 × `200 text/html`; 143 × `- warc/revisit`; 59 × `302 unk`; 19 × `301 unk`; 14 × `302 text/html`; 2 × `302 text/plain`; 2 × `301 text/html` |
| Span of `200 text/html` | 2008-01-13 → 2026-08-13 | 2024-05-28 → 2026-10-26 |
| Largest gap between consecutive `200 text/html` captures | 87 days (2008-06-26 → 2008-09-21) | 29 days (2025-09-29 → 2025-10-29) |
| `200 text/html` rows with `length` < 5,000 bytes | not computed | 210 of 436 (likely JS shells — see below) |

This is a very heavily archived account. A small token-linked account will usually have few or zero captures; the same method applies but expect sparse results. [INFERRED]

What a capture actually contains (raw `id_` fetch, 7 captures inspected):

| Capture | Size | Numeric user id | Bio | Posts | Notes |
|---|---|---|---|---|---|
| 2012-01-05 `twitter.com` | 162 KB | yes — `data-user-id="<id>"` (24×) | not detected by the patterns tried | yes — `data-tweet-id` | server-rendered legacy HTML |
| 2020-01-01 and 2020-06-29 `twitter.com` | 644 KB / 620 KB | yes — `data-user-id` (39–40×) | yes — `ProfileHeaderCard-bio` element | yes — `data-tweet-id` + `data-time="<unix>"` | best era for parsing |
| 2019-06-17 `twitter.com/<user>/status/<id>` | 516 KB | yes — `data-user-id` | yes (profile card present) | yes — post text in `og:description`, `data-tweet-id`, `data-time` | individual status page |
| 2023-07-24 `twitter.com` | 2.1 MB | indirectly — `profile_banners/<id>/` | not detected | yes — 102 `data-testid="tweetText"` nodes, 105 distinct status ids | server-side-rendered React HTML; contains "JavaScript is not available" fallback too |
| 2024-09-12 `x.com` | 3.6 KB | **no** | yes — `<meta property="og:description">` / `name="description"` | **no** | shell with meta tags only; also has `og:title` "Name (@handle) on X" |
| 2025-04-15 `x.com` | 249 KB | no | no | no | "Something went wrong" error page (20 `"errors"` strings) — a `200` row with no usable data |
| 2026-10-26 `x.com` | 190 KB | indirectly — `profile_banners/<id>/` (14×) and `twitter:image` | yes — `og:description`; also `og:title`, `profile:username`, `twitter:data1` (post count), `twitter:data2` (joined month) | 5 distinct status ids referenced | rendered page |

Findings:

- `statuscode=200` and `mimetype=text/html` do **not** guarantee a usable page. Classify each capture after fetching (has id / has bio / shell / error page) and record that in the case file.
- Parsers are era-specific, and meta attribute order differs between eras (`property=… content=…` vs `content=… property=…`).
- `rest_id` in embedded JSON was **not** found in any of the 7 captures; the id is available as `data-user-id` (≤2020) or inside the `profile_banners/<id>/` URL (2023, 2026; only if the account has a banner).
- Renames: the Wayback index is keyed by URL, i.e. by **handle**, not by user id. An old handle's captures are found only if the old handle is already known. Captures under the old handle that contain the same numeric id are the evidence linking the two. `original` preserves handle capitalisation at capture time.
- Individual status URLs are captured: `url=twitter.com/<user>/status/*&collapse=urlkey&filter=statuscode:200` returned rows (first 8 shown in the shape file), including `/photo/1` sub-URLs and junk keys (`/status`, `/status/1`). One status URL had 4 captures: two `200 text/html` (2019, 2021) and two `302 text/plain` (2025) — recent captures of old `twitter.com` status URLs are redirects.
- Citable evidence per capture: replay URL `https://web.archive.org/web/<timestamp>/<original>` + `memento-datetime` header (capture time) + CDX `digest`.

### 2.5 Storing/displaying Wayback data in another product

Covered by 2.3: research/scholarship-only grant, fair-use certification, no warranty of accuracy, "not to collect or store personal data about anyone". The archived X pages also remain X's/users' content; the archive grants no licence to it. Linking to the capture and quoting short excerpts with the capture timestamp is the conservative pattern. [INFERRED] from the terms text.

---

## 3. archive.today (archive.ph / archive.is) and Memento aggregators

### 3.1 archive.today

| Endpoint | Auth | Cost | Limits | Fields returned | Where it stops | Terms | Source URL | Tag |
|---|---|---|---|---|---|---|---|---|
| Official API | — | — | — | **NOT FOUND.** No official API documentation page was located. | — | Terms/FAQ: PAGE DID NOT LOAD: https://archive.ph/faq | — | NOT FOUND |
| `https://archive.ph/timemap/<url>` | none | free | unknown | Could not be observed. | PAGE DID NOT LOAD: connection timed out after 63 s (HTTP 000) | unknown | live attempt | [VERIFIED] that it did not load |
| `https://archive.ph/newest/<url>` | none | free | unknown | Could not be observed. | PAGE DID NOT LOAD: timed out after 66 s | unknown | live attempt | [VERIFIED] that it did not load |
| `https://archive.is/timemap/<url>` | none | free | unknown | Could not be observed. | PAGE DID NOT LOAD: timed out after 61 s | unknown | live attempt | [VERIFIED] that it did not load |
| `https://archive.today/timegate/<url>` | none | free | unknown | Could not be observed. | PAGE DID NOT LOAD: no response before the 120 s cut-off | unknown | live attempt | [VERIFIED] that it did not load |
| `https://archive.ph/` (root) | — | — | — | — | PAGE DID NOT LOAD: TCP connect timed out after 20 s (IP 104.36.80.107) | — | live attempt | [VERIFIED] |

Honest status: nothing from archive.today loaded from this environment, so whether `/newest/`, `/timemap/` and `/timegate/` currently exist, what they return, and how the captcha behaves could **not** be confirmed. Non-official descriptions (ArchiveTeam wiki, https://wiki.archiveteam.org/index.php/Archive.today, via search snippet only) say the site offers URL patterns for latest/all snapshots and that automated clients frequently hit CAPTCHAs. [INFERRED] — unverified, and no captcha was encountered or bypassed here. Recommendation: do not design a dependency on archive.today; at most store a user-supplied archive.today link as a citation.

### 3.2 Memento aggregators

| Service | Status | Source | Tag |
|---|---|---|---|
| Time Travel (`timetravel.mementoweb.org`, `/timemap/json/<url>`, `/api/json/<ts>/<url>`) | **Discontinued.** DNS returns NXDOMAIN. The project's About page: "The Time Travel service was a Memento aggregator that allowed searching across a wide range of public web archives… It operated between 2015 and 2025 as an official service of the Research Library of the Los Alamos National Laboratory"; the site is now a static volunteer-run GitHub Pages site "brought online in 2026". | https://mementoweb.org/about/ ; live DNS lookup | [VERIFIED] |
| MemGator (Old Dominion University), `https://memgator.cs.odu.edu/timemap/json/<url>` | Host answers, but two requests for a status URL that the Wayback Machine holds 4 captures of returned **HTTP 404 "404 page not found"** with header `x-memento-count: 0`. Not usable as observed; no documentation was read. | live calls | [VERIFIED] (observed result) |
| Memento protocol on the Wayback Machine itself | Works (`/web/timemap/link/<url>`, timegate `/web/<url>`). Use it directly. | live call | [VERIFIED] |

Net: there is currently no working multi-archive aggregator confirmed. Query the Wayback Machine directly.

---

## 4. Alternatives (ALL UNOFFICIAL)

None of these is an X product. Each obtains X data by means X's terms prohibit unless separately licensed ("crawling or scraping the Services in any form, for any purpose without our prior written consent is expressly prohibited"; liability also for one who "induce[s] or knowingly facilitate[s] others"). None of the pages read states a licence from X. Risk versus the official API: account/app suspension if the same entity also holds X developer access, contract exposure under the ToS clauses in 1.4, service disappearing without notice, and no way to verify data provenance for citation.

| Source | What it offers | Price | Limits | Rename history? | Terms / provenance statement | Source URL | Tag |
|---|---|---|---|---|---|---|---|
| **memory.lol** (UNOFFICIAL) | Historical screen names per account id, or accounts per screen name. `https://api.memory.lol/v1/tw/{screen_name}` and `/v1/tw/id/{account_id}`. Response: `accounts[]` with `id` and `screen-names` mapping each name to observation dates (two dates = first and last day observed; `null` = no date). README: "542 million historical screen names for 443 million Twitter accounts", data "scraped" mainly from the Twitter Stream Grab and the Wayback Machine, coverage "fairly good… going back to 2011". | Free | "public access to the tool is currently limited to historical facts that have been observed in the past 60 days"; full index only for approved researchers/journalists (GitHub/Google login) | **Yes** (dated observations), but recency of the dataset and current availability are not stated; "subject to change at any time, including its availability" | Software under the Anti-Capitalist Software License v1.4 (not open source; restricts use by ordinary companies) | https://github.com/travisbrown/memory.lol | [INFERRED] (non-official source; endpoint not called) |
| **Lolarchiver** (UNOFFICIAL) | Twitter "History lookup": "Search by current handle, by user ID, or by an old username to find who holds it now"; lists old/new handles "with the date each change was found"; display name, bio, location, website changelogs; "Coverage runs from 2011 to today". | "0.06€" per query (homepage claim) | not stated | **Yes** (claimed) | Data sources not named. API docs page showed only navigation; ToS text not read. | https://lolarchiver.com/ ; https://lolarchiver.com/api_documentation | [INFERRED] |
| **Sorsa (formerly TweetScout)** (UNOFFICIAL) | "TweetScout is now Sorsa: same team and data". Homepage lists score/follower endpoints only; handle history appears in the account report UI, no API endpoint for it listed on the page. | Sorsa Plus $49/month (not API); API "100 free requests", paid API prices on a page not read | not stated | UI only, as far as the page shows | "Sorsa is not affiliated with X Corp." Data source not named. PAGE DID NOT LOAD: https://api.tweetscout.io/v2/docs/ (HTTP 403). | https://sorsa.io/ (redirect target of https://tweetscout.io/api) | [INFERRED] |
| **TwitterAPI.io** (UNOFFICIAL) | User info, user tweets, advanced search, followers. | $0.15 per 1,000 tweets; profiles $0.18 per 1,000 (single lookups); min $0.00015 per call; 100,000 credits = $1 | 20 requests/s default | **No** endpoint listed | "independent third-party service. Not affiliated with, endorsed by, or sponsored by X Corp." Sourcing not explained. | https://twitterapi.io/pricing ; https://docs.twitterapi.io/introduction | [INFERRED] |
| **SocialData** (UNOFFICIAL) | Profile by id/username, search with advanced operators, user tweets; **monitors** with webhooks for a user's new tweets and **profile changes**. | $0.0002 per tweet or profile; monitors flat ~$0.0069/hour each (≈ $4.99/month for 1–10 monitors, falling to ≈ $2.49 at 1000+) | 120 requests/min per key | **No** history; profile-change monitor is forward-only | Calls itself a "Twitter API alternative"; no sourcing or affiliation statement on the pages read. | https://docs.socialdata.tools/ ; https://socialdata.tools/pricing.md | [INFERRED] |
| **Apify actors** (UNOFFICIAL; example: `apidojo/tweet-scraper`) | Tweet search/scrape returning tweet + author objects (incl. `author.id`). Built by a third-party developer, not by Apify. | "from $0.40 / 1,000 tweets" | Each query must return ≥ 50 tweets; single-tweet fetch not allowed; **"monitoring" (re-running the same query at short intervals) is prohibited by the actor**; 1 concurrent run | No | No statement on X terms. | https://apify.com/apidojo/tweet-scraper | [INFERRED] |
| **RapidAPI listings** (UNOFFICIAL) | Marketplace of third-party X scrapers; not reviewed individually. | varies per listing — NOT FOUND | — | not confirmed | — | — | NOT FOUND (not researched) |
| **pump.fun-specific** | No official pump.fun developer documentation describing X-account history was found. Third-party references show token metadata carries a free-text `twitter` field (sometimes a handle, sometimes a full post URL) set by the creator. That field is an input to this module (the handle to resolve), not a source of history. | — | — | No | — | search results only (e.g. https://docs.bitquery.io/docs/blockchain/Solana/Pumpfun/Pump-Fun-API/ , third-party mirrors) | [INFERRED]; official docs NOT FOUND |

---

## 5. Explicit answers

### (a) Can rename history be obtained from an official source at all?

- **Past renames (before you start watching): no.** The X API exposes only the current `username`; no history field or endpoint exists in the official index. [VERIFIED] https://docs.x.com/x-api/llms.txt , https://docs.x.com/x-api/fundamentals/data-dictionary
- **Future renames: yes, officially.** Subscribe to XAA `profile.update.handle` for the account's `user_id`; each event carries `before`, `after` and `created_at`. Also `profile.update.bio`, `.screenname`, `.url`. [VERIFIED] https://docs.x.com/x-api/activity/introduction , https://docs.x.com/x-api/activity/event-payloads
- **Past renames with evidence, non-X:** Wayback captures. Works only when the old handle is already known or guessed (index is by URL); proof = a capture under the old handle containing the same numeric id. Dates are bounded by capture times, not exact. [VERIFIED] mechanism, section 2.4
- **Past renames, discovery of unknown old handles:** only unofficial datasets (memory.lol, Lolarchiver, Sorsa UI). [INFERRED]

### (b) Counting/listing posts that mention a mint; how far back

| Method | Query | Reach | Cost | Tag |
|---|---|---|---|---|
| Count only | `GET /2/tweets/counts/all?query=from:<username> "<MINT>"&start_time=…&granularity=day` | March 2006 → now; default last 30 days; 31 days per page | $0.010 per request (per page) | [VERIFIED] endpoint/price; query behaviour for a mint string [INFERRED] |
| Count, recent | `GET /2/tweets/counts/recent` same query | last 7 days | $0.005 per request | [VERIFIED] |
| List with text + timestamps | `GET /2/tweets/search/all?query=from:<username> ("<MINT>" OR url:"<MINT>")&tweet.fields=created_at,entities&max_results=500&start_time=…` | March 2006 → now; default last 30 days | $0.005 per post returned | [VERIFIED] endpoint/price; [INFERRED] operator behaviour |
| List, recent | `GET /2/tweets/search/recent` | last 7 days | $0.005 per post | [VERIFIED] |
| Timeline scan (no search) | `GET /2/users/{id}/tweets`, filter client-side | 3,200 most recent posts | $0.005 per post (up to $16.00 for 3,200) | [VERIFIED] |

Per "tier": pay-per-use has both 7-day and full-archive endpoints; Enterprise has both with longer queries (4,096 chars) and custom limits; legacy Free/Basic/Pro reach: NOT FOUND in current docs. Caveats [VERIFIED]: counts "may not exactly match search results"; retweets are no longer returned by keyword search (2026-05-04); deleted posts are not returned, so the count is "posts still live now", not "posts ever made".

### (c) Detecting a deleted post

1. **Official, forward-looking:** XAA `post.delete` for the watched `user_id` → `{id, author_id}` + event `created_at`. Free. Only from subscription time; only public accounts. [VERIFIED]
2. **Official, for IDs you already hold:** look the ID up — `GET /2/tweets?ids=` returns `errors[]` with `resource-not-found` for missing ones (partial-error format), or run a Batch Compliance job to get `action: delete` with `reason: deleted | protected | deactivated | suspended` (distinguishes a deleted post from a protected/suspended account). [VERIFIED] https://docs.x.com/x-api/fundamentals/response-codes-and-errors , https://docs.x.com/x-api/compliance/batch-compliance/introduction
3. **Archive-only posts:** list captured status URLs with CDX (`url=twitter.com/<handle>/status/*` and `x.com/<handle>/status/*`, `collapse=urlkey`, `filter=statuscode:200`), extract post IDs, then check each ID against the X API (step 2). IDs that are captured but no longer resolve are "deleted, surviving in archive". Cite the capture URL + `memento-datetime`. [VERIFIED] for the CDX part; the combination is [INFERRED] design
4. Once deletion is known, any copy of the text obtained **via the X API** has to be deleted (Agreement IV.B / Policy "Content compliance"); only the archive-hosted capture can be cited. [VERIFIED] terms text

### (d) Cheapest compliant setup (~1 account per case, daily re-check of watched accounts)

"Compliant" here means: official X API only for X data, Wayback for history, no scraping providers — and is conditional on the surveillance/tracking clause being cleared with X (1.4). Prices from https://docs.x.com/x-api/getting-started/pricing [VERIFIED]; the arithmetic is mine [INFERRED].

**Per case (one-off):**

| Step | Call | Arithmetic | Cost |
|---|---|---|---|
| Resolve handle → id + current profile | `GET /2/users/by/username/{u}?user.fields=created_at,description,entities,url,…` | 1 user × $0.010 | $0.010 |
| Count mint mentions since token creation (≤ 31 days window) | `GET /2/tweets/counts/all` | 1 request × $0.010 | $0.010 |
| Fetch matching posts (assume 20 matches) | `GET /2/tweets/search/all` | 20 posts × $0.005 | $0.100 |
| Wayback: CDX profile list (both hosts), CDX status prefix, ~10 raw captures | free | — | $0.000 |
| **Total, minimal** | | 0.010 + 0.010 + 0.100 | **$0.12** |
| Optional: snapshot latest 100 posts | `GET /2/users/{id}/tweets?max_results=100` | 100 × $0.005 | + $0.50 → **$0.62** |
| Optional: count over the account's whole life (e.g. 24 months) | counts/all, 31 days per page | 24 pages × $0.010 | + $0.24 |
| Optional: verify N archive-found post IDs still exist | `GET /2/tweets?ids=` | N × $0.005 for those that still exist (missing ones return no data) | e.g. 50 live → $0.25 |

**Per watched account per month — option A, daily polling:**

| Step | Arithmetic | Cost |
|---|---|---|
| Daily `GET /2/users/{id}` (username/bio/url/name diff) | 30 × 1 user × $0.010 | $0.30 |
| Daily `GET /2/users/{id}/tweets?since_id=<last>` | P new posts × $0.005; days with no new posts return no data → not billed | $0.005 × P |
| **Total** | e.g. P = 150 posts/month → 0.30 + 0.75 | **$1.05** (floor $0.30 when the account is silent) |

**Per watched account per month — option B, XAA subscriptions (cheaper and more precise):**

| Step | Arithmetic | Cost |
|---|---|---|
| 6 subscriptions per account: `profile.update.handle`, `.screenname`, `.bio`, `.url`, `post.create`, `post.delete` | subscription calls: no listed price | $0.00 |
| Profile change events | C changes × $0.005 | e.g. 2 → $0.01 |
| New post events | P posts × $0.005 | e.g. 150 → $0.75 |
| Deleted post events | not billed | $0.00 |
| **Total** | 0.01 + 0.75 | **$0.76** (≈ $0.00 when the account is silent) |

Option B limits: 1,500 subscriptions on self-serve ÷ 6 = **250 watched accounts** max; needs an always-on stream consumer (2 connections allowed) or a public webhook endpoint. A weekly `GET /2/users/{id}` reconciliation ($0.010 × ~4 = $0.04/month) is a sensible safety net against missed events. [INFERRED] design; limits [VERIFIED].

Wayback side: free; one authenticated Save Page Now capture per watched account per day fits the published limits (5 per URL per day; 30,000 per day per user), and gives an independent, citable snapshot. Whether X serves the archive's crawler a usable page on a given day is not guaranteed (see the 2025 error-page capture). [VERIFIED] limits; [INFERRED] usefulness

---

## 6. TypeScript client notes

### X API

| Item | Finding | Source | Tag |
|---|---|---|---|
| Official SDK exists | Yes: "TypeScript XDK", npm package **`@xdevplatform/xdk`**. Launched 2025-11-03 ("Launch of the Python and TypeScript XDKs"). | https://docs.x.com/xdks/typescript/overview , https://docs.x.com/changelog | [VERIFIED] |
| Version | npm `latest` = **0.6.6**, published 2026-07-25; `next` = 0.2.5-beta. License MIT; `types: ./dist/index.d.ts`; engines `node >=16.14`. The docs reference index is titled "X API SDK v2.152 - v0.4.0", i.e. the docs reference lags the npm release. | https://registry.npmjs.org/@xdevplatform/xdk (live) ; https://docs.x.com/xdks/typescript/llms.txt | [VERIFIED] |
| Typed | "written in TypeScript and includes full type definitions. No additional type packages are required." Requirements: Node.js 16+, TypeScript 4.5+. Namespaced types, e.g. `Users.GetByUsernameResponse`, `Schemas.User`. | https://docs.x.com/xdks/typescript/install , https://docs.x.com/xdks/typescript/overview | [VERIFIED] |
| Pre-1.0 | Version 0.x → expect breaking changes between minors. | npm registry | [INFERRED] from semver convention |
| App-only auth | `new Client({ bearerToken })`. `ClientConfig`: `baseUrl`, `bearerToken`, `accessToken`, `oauth1`, `headers`, `timeout` (ms), `retry` (boolean, "automatically retry failed requests"), `maxRetries`. Bearer token comes from the console, or from `POST /oauth2/token` with `grant_type=client_credentials` and Basic auth of key:secret; "one App only Access Token is valid for an application at a time". | https://docs.x.com/xdks/typescript/reference/interfaces/ClientConfig , https://docs.x.com/fundamentals/authentication/oauth-2-0/application-only | [VERIFIED] |
| Calls used here | `client.users.getByUsername(name, { userFields: [...] })`, `client.users.get(id, {...})`, `client.users.getUsers({ ids, userFields })`; Python docs show `client.posts.search_recent(...)` — the TypeScript method names for search/counts/activity were not read. | https://docs.x.com/x-api/users/lookup/quickstart , https://docs.x.com/x-api/posts/search/quickstart/recent-search | [VERIFIED] for users; search/counts/activity method names NOT confirmed |
| Errors | `ApiError extends Error` with `status`, `statusText`, `headers: Headers`, `data`. Paginators expose `.rateLimited`, `.done`, `.fetchNext()`, async iteration. | https://docs.x.com/xdks/typescript/reference/classes/ApiError , https://docs.x.com/xdks/typescript/pagination | [VERIFIED] |
| Rate-limit headers | `x-rate-limit-limit`, `x-rate-limit-remaining`, `x-rate-limit-reset` (Unix seconds when the window resets). Read them from `ApiError.headers` or raw `fetch` responses. | https://docs.x.com/x-api/fundamentals/rate-limits | [VERIFIED] |
| 429 behaviour | "Exceeding limits results in a 429 error until the window resets." Documented body `{"errors":[{"code":88,"message":"Rate limit exceeded"}]}`; the errors page documents problem+json types `…/rate-limit-exceeded` and `…/usage-capped` (429 also means "usage cap exceeded"). Recovery: wait until `x-rate-limit-reset`, then exponential backoff. Rate limits and billing are separate. No `Retry-After` header is documented. | https://docs.x.com/x-api/fundamentals/rate-limits , https://docs.x.com/x-api/fundamentals/response-codes-and-errors | [VERIFIED] |
| Out of credits | "API requests will fail until you purchase more credits"; requests "blocked" at spending limit or negative balance. The exact HTTP status/body for this case: NOT FOUND. | https://docs.x.com/x-api/fundamentals/post-cap , https://docs.x.com/x-api/getting-started/pricing | [VERIFIED] / status NOT FOUND |
| Partial errors | HTTP 200 may carry both `data` and `errors[]` (`resource_id`, `resource_type`, `title`, `detail`, `type`). Always inspect `errors` on 200. | https://docs.x.com/x-api/fundamentals/response-codes-and-errors | [VERIFIED] |
| 5xx | 500/502/503/504 → "wait and retry". | same | [VERIFIED] |
| SDK auto-retry semantics | What `retry: true` retries (429? 5xx?) and with what delay is not described on the pages read. | — | NOT FOUND |

### Wayback / CDX

| Item | Finding | Source | Tag |
|---|---|---|---|
| Official SDK | None for JavaScript/TypeScript found on archive.org/developers or the API help page. Use plain HTTP (`fetch`). | https://archive.org/developers/index.html , https://archive.org/help/wayback_api.php | [VERIFIED by absence]; a Python `internetarchive` library exists but was not reviewed |
| Response parsing | CDX `output=json` = array of string arrays, header row first; with `showResumeKey=true` the tail is `[]`, `["<key>"]`. Empty result set shape was not captured. Timemap `link` is `application/link-format` text. Availability is a JSON object. | live calls | [VERIFIED] |
| Compression | "By default, CDX server returns gzip encoded data for all queries"; `gzip=false` disables. | CDX README | [VERIFIED] |
| Throttling | No published numbers. Observed header `x-rl: 0`. Recommended client behaviour: serial requests with a delay, identify the client in `User-Agent`, cache CDX results, use `limit`/`resumeKey` instead of huge single queries. | live calls; recommendation is mine | header [VERIFIED]; recommendation [INFERRED] |
| Status codes when overloaded/limited | Observed **503** with an HTML "Temporarily Offline" body on a heavy query. CDX README: unsupported pagination returns **400**. 429 with a block period is community-reported, not observed. Always check `content-type` before `JSON.parse`. | live calls; CDX README | 503/400 [VERIFIED]; 429 [INFERRED] |
| Timeouts | A prefix query took 44 s; set client timeouts ≥ 60 s for prefix queries and retry with backoff. | live call | [VERIFIED] |
| SPN2 | Async: POST → `job_id` → poll `/save/status/<job_id>` (docs example polls every 5 s); status kept ~1 hour; check `/save/status/user` for available slots. | SPN2 doc | [VERIFIED] |

---

## Missing shapes

Not saved, because no official example was found and no free unauthenticated call exists:

1. X `profile.update.handle` event — docs say "Same before / after payload shape" but give no example body.
2. X `GET /2/users/{id}/tweets` (user timeline) response — no example on the pages read (reference page has schema only).
3. X `GET /2/tweets/search/all` response — documented as the same envelope as recent search; no separate example saved.
4. X Batch Compliance job result line (`action` / `reason` per ID) — table only, no JSON example read.
5. X out-of-credits / spending-limit error body.
6. X `429` response headers as actually returned (only the header names are documented).
7. Wayback CDX response for a URL with zero captures, and a CDX 429 body.
8. archive.today `/timemap/`, `/newest/`, `/timegate/` — nothing loaded.
9. Memento aggregator (Time Travel) — service discontinued; MemGator returned 404.
10. memory.lol, Lolarchiver, Sorsa, TwitterAPI.io, SocialData responses — unofficial; not called.

Saved shapes are listed at the end.

## Could not confirm (ordered by importance)

1. **Whether this use case is allowed under the Developer Agreement's "investigating or tracking X users or X Content" clause**, and whether citing archive captures of deleted posts next to an X API integration is acceptable. The docs do not answer this; it requires X's written approval or legal advice.
2. **Whether a keyword / `url:` query matches a 32–44 character base58 mint address** (tokenization of long alphanumeric strings is not documented), and whether `from:<numeric id>` works on search (documented only for PowerStream). Needs one paid test (cost ≈ $0.01–0.02).
3. **Legacy Free / Basic / Pro**: whether they can still be bought, their prices and caps. Official pages say both "no subscriptions" and "Basic and Pro plans remain available"; developer.x.com pricing did not render.
4. **XAA delivery guarantees**: completeness, latency, replay after disconnect for XAA specifically, and whether events are billed when delivered to both stream and webhook. Also the `screenname` vs `handle` naming conflict between changelog and reference.
5. **Whether pay-per-use scope ("limited number of end-users") fits the product at launch**, and Enterprise pricing.
6. **Current Internet Archive Terms of Use text** (live page did not render; 2014 text read from a 2024 capture) and any official request-rate limits for CDX / replay.
7. **Official documentation of the `id_` / `if_` replay flags** (behaviour observed; only pywb documents them).
8. **Price of Batch Compliance jobs** and of subscription-management calls (not on the pricing table).
9. **Whether the X `counts` endpoints include posts that search hides**, i.e. how large the documented count/search mismatch is in practice.
10. **archive.today**: existence and behaviour of every endpoint, captcha behaviour, terms.
11. **How `x-rl` / `x-na` / `x-ts` CDX headers should be interpreted.**
12. **Data freshness and current availability of memory.lol**; data sources and ToS of Lolarchiver; Sorsa API endpoint list and prices.
13. **TypeScript XDK method names for search, counts, activity subscriptions and stream**, and what `retry: true` actually does.

## Pages that did not load

- PAGE DID NOT LOAD: https://developer.x.com/ (JavaScript shell only; `#pricing` not in HTML)
- PAGE DID NOT LOAD: https://developer.x.com/en/products/x-api (HTTP 402 to the fetch tool; via curl it redirects to a docs.x.com "Page Not Found")
- PAGE DID NOT LOAD: https://x.com/en/tos via the fetch tool (HTTP 402) — loaded successfully via curl, so quotes above are verified
- PAGE DID NOT LOAD: https://docs.x.com/x-api/users/lookup/quickstart/user-lookup-quickstart (404; correct page is https://docs.x.com/x-api/users/lookup/quickstart)
- PAGE DID NOT LOAD: https://archive.org/about/terms.php (JavaScript required; read via a 2024 Wayback capture instead)
- PAGE DID NOT LOAD: https://archive.org/developers/wayback-cdx-server.html (404)
- PAGE DID NOT LOAD: https://web.archive.org/cdx/search/cdx?url=twitter.com/nasa/status/*&showNumPages=true (HTTP 503 "Temporarily Offline")
- PAGE DID NOT LOAD: https://archive.ph/ , https://archive.ph/faq , https://archive.ph/timemap/… , https://archive.ph/newest/… , https://archive.is/timemap/… , https://archive.today/timegate/… (connection timeouts; the fetch tool also refuses archive.ph)
- PAGE DID NOT LOAD: http://timetravel.mementoweb.org/ (NXDOMAIN), http://labs.mementoweb.org/ (NXDOMAIN)
- PAGE DID NOT LOAD: https://memgator.cs.odu.edu/timemap/json/… (HTTP 404, `x-memento-count: 0`)
- PAGE DID NOT LOAD: https://api.tweetscout.io/v2/docs/ (HTTP 403)
- PAGE DID NOT LOAD (content): https://lolarchiver.com/api_documentation (navigation only)

## Shape files written

In `../shapes/`:

- `x-api-users-by-username.json` (official docs example)
- `x-api-users-by-id.json` (official docs example)
- `x-api-users-lookup-fields.json` (official docs example, full profile fields + entities)
- `x-api-user-not-found.json` (official docs example)
- `x-api-search-recent.json` (official docs example)
- `x-api-counts-recent.json` (official docs example)
- `x-api-activity-profile-update.json` (official docs example)
- `x-api-activity-post-delete.json` (official docs example, trimmed)
- `x-api-activity-subscription-create.json` (official docs example)
- `x-api-error-429.json` (official docs example)
- `wayback-available.json` (live unauthenticated call)
- `wayback-cdx.json` (live unauthenticated call)
- `wayback-cdx-status-prefix.json` (live unauthenticated call)
- `wayback-capture-headers.json` (live unauthenticated call; headers only)
- `wayback-spn2.json` (official docs example)
- `memento-timemap.json` (live unauthenticated call; Wayback timemap, 4 mementos trimmed to 3)
