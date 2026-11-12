# Infra research: DB/hosting + queues, auth (SIWS + magic link), status delivery

All sources accessed 2026-11-12. Marks: **[V]** official page loaded and states it; **[I]** inferred / non-official (named); **[NE]** not found on the official page.
Pages were read through a fetch-and-summarise tool or curl + text extraction; figures are as the page showed them on that date.

## A. Database and hosting

### A1. Managed Postgres: free and cheapest paid tiers

| Option | What | Price | Limits | Source URL | Mark |
|---|---|---|---|---|---|
| Supabase Free | Postgres + Auth + Storage + Realtime | $0 | 500 MB DB, shared CPU / 500 MB RAM, 5 GB egress, 50,000 MAU, 1 GB file storage, 2 active projects; no backups, no PITR; 1-day logs | https://supabase.com/pricing | [V] |
| Supabase Free pause | inactivity pause | - | "Free projects are paused after 1 week of inactivity"; paid never paused | https://supabase.com/pricing | [V] |
| Supabase Pro | cheapest paid | from $25/mo (incl. $10 compute credit = one Micro) | 8 GB disk/project then $0.125/GB; 250 GB egress; 100,000 MAU then $0.00325/MAU; daily backups kept 7 days; PITR add-on $100/mo per 7 days | https://supabase.com/pricing | [V] |
| Supabase compute | Nano(free)/Micro/Small | $0 / ~$10 / ~$15 per mo | Nano & Micro: 60 direct conns, 200 pooler clients; Small: 90 / 400 | https://supabase.com/docs/guides/platform/compute-and-disk | [V] |
| Supabase regions | AWS regions | - | 17 specific AWS regions (e.g. us-east-1, eu-central-1, eu-west-1, sa-east-1); page does not say if Free can pick any | https://supabase.com/docs/guides/platform/regions | [V] (Free-plan region choice [NE]) |
| Neon Free | serverless Postgres | $0, no card | 100 projects; 100 CU-hours/project; autoscale to 2 CU (8 GB); 1 GB storage/project (20 GB total); 6 h history (PITR); 10 branches | https://neon.com/pricing | [V] |
| Neon scale-to-zero | auto-suspend | - | Suspends after 5 min idle; cannot be disabled on Free, can on Launch | https://neon.com/pricing | [V] |
| Neon Launch | cheapest paid, pay-as-you-go | $0.106/CU-hour, $0.35/GB-month, no minimum; Neon's own example ~ $15/mo | up to 16 CU; history up to 7 days (restore $0.20/GB-mo) | https://neon.com/pricing | [V] |
| Neon connections | pooling | - | 0.25 CU = 112 max_connections (105 usable); PgBouncer transaction mode, 10,000 client conns, pool = 90% of max_connections; not configurable | https://neon.com/docs/connect/connection-pooling | [V] |
| Neon regions | AWS only for new projects | - | 8 AWS regions incl. us-east-1, eu-central-1, sa-east-1; Azure deprecated; Free projects inactive 90+ days subject to deletion (from 2026-10-05) | https://neon.com/docs/introduction/regions | [V] |
| Railway Free / Trial | usage-billed containers | $0; Free $1/mo usage; Trial $5 one-off, 30 days | Free: 0.5 GB RAM / 1 vCPU / 0.5 GB volume per service | https://railway.com/pricing , https://docs.railway.com/reference/pricing/plans | [V] |
| Railway Hobby | cheapest paid | $5/mo incl. $5 usage; RAM $10/GB-mo, CPU $20/vCPU-mo, volume $0.15/GB-mo, egress $0.05/GB | 5 GB max volume per service on Hobby (1 TB on Pro, $20/mo) | https://docs.railway.com/reference/pricing/plans | [V] |
| Railway Postgres | template, single node | billed as above (no separate DB price) | Railway-maintained image on official Postgres; pooling, backups, HA all opt-in (PgBouncer guide, Patroni HA); connection limit not stated | https://docs.railway.com/guides/postgresql | [V] (conn limit [NE]) |
| Railway backups | volume snapshots | same rate as volume storage (incremental) | daily (kept 6 d), weekly (27 d), monthly (89 d); no PITR mentioned; plan eligibility not stated | https://docs.railway.com/reference/backups | [V] (PITR [NE]) |
| Railway regions | 4 | - | California, Virginia, Amsterdam, Singapore | https://docs.railway.com/reference/regions | [V] |
| Render Postgres Free | | $0 | 256 MB RAM, 0.1 CPU, 100 conns, 1 GB storage; **expires 30 days after creation** (+14-day grace, then deleted); no backups; 1 per workspace | https://render.com/pricing , https://render.com/docs/free | [V] |
| Render Postgres paid | cheapest instances | $6/mo (0.1c-256mb), $19/mo (0.5c-1g, 1 GB RAM), $40/mo (1c-2g) + storage $0.30/GB | <8 GB RAM = 100 conns; storage 1 GB or multiples of 5 GB; PG 13-18; connection pooling listed | https://render.com/pricing , https://render.com/docs/postgresql-creating-connecting | [V] |
| Render workspace / PITR | Hobby $0, Pro $25/mo + compute | - | PITR window 3 days (Hobby) / 7 days (Pro+); logical exports kept 7 days; no recovery on Free | https://render.com/pricing , https://render.com/docs/postgresql-backups | [V] |
| Render regions | 5 | - | Oregon, Ohio, Virginia, Frankfurt, Singapore | https://render.com/docs/regions | [V] |
| Fly.io MPG | Managed Postgres | Basic $38/mo (shared-2x, 1 GB); Starter $72/mo (2 GB); storage $0.28/GB-mo | HA, backups and PgBouncer pooling on all plans; PG 16 or 17, no in-place major upgrade; max 1 TB | https://docs.fly.io/mpg | [V] |
| Fly.io MPG free tier | | - | None listed | https://docs.fly.io/mpg | [NE] |
| Fly.io MPG regions | | - | MPG in ams, dfw, fra, iad, lax, lhr, nrt, ord, sin, sjc, syd, yyz, gru (and others per table) | https://docs.fly.io/reference/regions | [V] |
| AWS RDS (baseline) | db.t4g.micro Single-AZ PG, us-east-1 | $0.016/h (~$11.7/mo [I] = x730 h); db.t3.micro $0.018/h; db.t4g.small $0.032/h; gp3 $0.115/GB-mo; backup beyond free $0.095/GB-mo | 2 vCPU / 1 GiB (t4g.micro); T-class Unlimited CPU credits $0.075/vCPU-h | AWS Price List API: https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/us-east-1/index.csv ; https://aws.amazon.com/rds/postgresql/pricing/ | [V] (pricing page tables did not render; numbers from AWS's official price list file) |
| AWS free tier | | accounts after 2025-07-15: $100 credits (+ up to $100), up to 12 months; older accounts: 750 h/mo single-AZ + 20 GB gp2 + 20 GB backup for 12 months | | https://aws.amazon.com/rds/pricing/ | [V] |
| AWS RDS pooling / PITR | RDS Proxy, automated backups | - | not researched in detail | - | [NE] |

PAGE DID NOT LOAD (tables missing in fetch): https://render.com/pricing via fetcher (recovered with curl), https://aws.amazon.com/rds/postgresql/pricing/ (instance tables not rendered).

### A2. What Supabase bundles beyond Postgres

| Feature | What | Limits / notes | Source URL | Mark |
|---|---|---|---|---|
| Auth: email magic link | built in | built-in email provider: **2 emails/hour** fixed; raise only with custom SMTP or Send Email hook; 60 s per-user OTP window | https://supabase.com/docs/guides/auth/rate-limits | [V] |
| Auth: Web3 / Solana | `supabase.auth.signInWithWeb3({ chain: 'solana' })`; "All Solana wallets"; signs a predefined message (EIP-4361-style), not a transaction; checks signature, domain/URI vs redirect URLs, issued within 10 min | Web3 sign-in 30 req / 5 min per IP (configurable); docs recommend CAPTCHA; `statement` required for most Solana wallets | https://supabase.com/docs/guides/auth/auth-web3 , https://supabase.com/docs/guides/auth/rate-limits | [V] |
| Row Level Security | Postgres RLS, `auth.uid()` in policies | enable on every table in an exposed schema; secret (`service_role`) key bypasses RLS when no user JWT attached | https://supabase.com/docs/guides/database/postgres/row-level-security | [V] |
| Realtime | Broadcast, Presence, Postgres Changes | Free: 200 concurrent conns, 2 M msgs/mo; Pro: 500 conns, 5 M msgs; WebSocket; Broadcast/Presence authorised by RLS on `realtime.messages` | https://supabase.com/docs/guides/realtime , https://supabase.com/docs/guides/realtime/authorization , https://supabase.com/pricing | [V] |
| Queues | built on **pgmq**; "exactly once ... within a customizable visibility window"; archive | retries/consumption API not described on overview page | https://supabase.com/docs/guides/queues | [V] (retries [NE]) |
| Cron | built on **pg_cron**; SQL, DB functions or HTTP requests; every second to yearly | recommends <=8 concurrent jobs, each <=10 min | https://supabase.com/docs/guides/cron | [V] |

### A3. Job queues for Node/TypeScript

| Option | Version (npm, 2026-11-12) | Requirements | Features | Extra service? | Source URL | Mark |
|---|---|---|---|---|---|---|
| pg-boss | 12.38.2 (2026-11-10), MIT, ships `index.d.ts` | Node >=22.12 (or Bun), **PostgreSQL 13+** | SKIP LOCKED; retries with exponential backoff; cron + RRULE scheduling; dead letter queues with redrive; priority; queue policies for rate limit / debounce / concurrency | No (uses your Postgres) | https://github.com/timgit/pg-boss , https://registry.npmjs.org/pg-boss | [V] |
| Graphile Worker | 0.18.0 (2026-09-08), MIT, "written natively in TypeScript" | Node 22.18+, **PostgreSQL 12+** | retries w/ exponential backoff (default 25 attempts over ~3 days); crontab with backfill; parallel by default, named queues run serially; `job_key` dedupe; LISTEN/NOTIFY "typically under 3ms"; at-least-once. No explicit DLQ (failed jobs stay after max attempts [I]) | No | https://worker.graphile.org/docs , https://worker.graphile.org/docs/requirements , https://registry.npmjs.org/graphile-worker | [V] (DLQ [NE]) |
| BullMQ | 6.7.5 (2026-11-11), MIT, TypeScript reference impl. | Redis 6.2+ (default) **or** built-in PostgreSQL backend (PG 13+, 14+ recommended, needs `pg`) | retries w/ backoff; job schedulers (cron / interval); rate limit + global concurrency per queue; per-worker concurrency; parent-child flows | Yes with Redis (default, "most battle-tested"); No with PG backend (status not labelled stable/beta) | https://docs.bullmq.io/ , https://docs.bullmq.io/guide/connections , https://docs.bullmq.io/guide/postgresql | [V] |
| Supabase Queues (pgmq) | n/a | Supabase / pgmq extension | see A2 | No (in-DB), but SQL-level API, no Node worker framework | https://supabase.com/docs/guides/queues | [V] |

Note: LISTEN/NOTIFY generally needs a session (direct) connection, not a transaction-mode pooler such as Neon's PgBouncer — Graphile requirements page did not state this. [I] (Postgres/PgBouncer general knowledge)

## B. Auth

### B1. Sign In With Solana (SIWS)

| Item | What | Detail | Source URL | Mark |
|---|---|---|---|---|
| Spec repo | phantom/sign-in-with-solana | SIWS spec, ABNF message format, sample frontend/backend | https://github.com/phantom/sign-in-with-solana | [V] |
| Wallet Standard feature | `SolanaSignIn = 'solana:signIn'` in `@solana/wallet-standard-features` (1.5.0) | Input fields all optional: domain, address, statement, uri, version, chainId, nonce, issuedAt, expirationTime, notBefore, requestId, resources (+ `useOffchainMessage`, feature v1.1.0+) | https://github.com/anza-xyz/wallet-standard/blob/master/packages/core/features/src/signIn.ts | [V] |
| Output | `account`, `signedMessage` (bytes), `signature`, `signatureType` ('ed25519' default) | wallet may modify message before signing -> server must re-check fields | same | [V] |
| Message text | "`<domain>` wants you to sign in with your Solana account:" + address, optional statement, then URI, Version, Chain ID, Nonce, Issued At, Expiration Time, Not Before, Request ID, Resources | wallet constructs the message; nonce >= 8 alphanumeric chars "to avoid replay attacks"; Phantom issuedAt threshold +/-10 min | https://github.com/phantom/sign-in-with-solana | [V] |
| Signs message, not tx | sample statement "This request will not trigger any blockchain transaction or cost any gas fee." | | https://github.com/phantom/sign-in-with-solana | [V] |
| Server verify | `verifySignIn(input, output)` from `@solana/wallet-standard-util` (1.2.0, Node >=22) | parses signedMessage, compares each field to `input`, checks address == public key, then `verifyMessageSignature` -> `ed25519.verify(sig, msg, pubkey, { zip215: false })` from `@noble/curves` | https://github.com/anza-xyz/wallet-standard/blob/master/packages/core/util/src/signIn.ts , .../util/src/signMessage.ts | [V] |
| Nonce storage / expiry | server-side nonce issue + single use | spec does not prescribe storage/expiry | https://github.com/phantom/sign-in-with-solana | [NE] |

### B2. Email magic link + wallet providers

| Option | What | Price | Limits | Source URL | Mark |
|---|---|---|---|---|---|
| Supabase Auth | magic link + `signInWithWeb3` Solana in same product | Free $0 / Pro $25 | 50k MAU free, 100k Pro then $0.00325/MAU; built-in email only 2/h -> need custom SMTP for real use | https://supabase.com/pricing , https://supabase.com/docs/guides/auth/rate-limits | [V] |
| Better Auth | self-hosted TS auth framework, MIT (npm) | free (library) | magic-link plugin: you supply `sendMagicLink` (own email sender); default expiry 300 s; SIWE plugin exists; **no Solana/SIWS plugin found** -> would wrap `verifySignIn` yourself | https://www.better-auth.com/docs/plugins/magic-link , https://www.better-auth.com/docs/plugins/siwe , https://registry.npmjs.org/better-auth | [V] (SIWS plugin [NE]) |
| Auth.js | "The Auth.js project is now part of Better Auth" | free | email provider requires a DB adapter; link valid 24 h; latest `next-auth` 4.24.15 | https://authjs.dev/getting-started/authentication/email | [V] |
| Clerk | hosted auth | Hobby free; Pro $25/mo ($20 annual) | 50,000 MRU/app free; overage $0.02/MRU (50,001-100k); email links on free; Solana Web3 provider supported (dashboard toggle) | https://clerk.com/pricing , https://clerk.com/docs/guides/configure/auth-strategies/web3/solana | [V] (Solana on Hobby tier [NE]) |
| Privy | wallet + email auth, embedded wallets | free 0-499 MAU; Core $299/mo (500-2,499); Scale $499/mo | SIWE and SIWS login supported; email login method exists | https://www.privy.io/pricing , https://docs.privy.io/authentication/user-authentication/login-methods/wallet | [V] |
| Dynamic | now under Fireblocks (dynamic.xyz/pricing 301 -> fireblocks.com) | Growth $249/mo up to 5,000 MAU, +$0.05/MAU; no free live tier (sandbox only) | email / Solana login per plan not confirmed | https://www.fireblocks.com/dynamic-pricing | [V] (features [NE]) |

### B3. Cross-domain sessions

| Item | Detail | Source URL | Mark |
|---|---|---|---|
| SameSite=None | "The `Secure` attribute must also be set"; some browsers default to Lax | https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie | [V] |
| Partitioned (CHIPS) | requires Secure; recommends `__Host-` prefix | same | [V] |
| fetch credentials | `credentials: "include"`; server must send `Access-Control-Allow-Credentials: true`; no `*` for Allow-Origin/Headers/Methods/Expose-Headers | https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS | [V] |
| Third-party cookie policy | "Third-party cookie policies will still apply ... regardless of any setup on the server"; browser may reject all third-party cookies | same | [V] |
| Bearer tokens | `Authorization` header unaffected by cookie policy but needs JS storage; **EventSource cannot send it** (see C) | inference from MDN pages above + C1 | [I] |
| Same-site subdomains | Serving API at api.<same registrable domain> makes cookies first-party (SameSite=Lax works) | general web-platform knowledge, not on a loaded page | [I] |

## C. Status delivery: SSE vs polling

### C1. EventSource behaviour

| Item | Detail | Source URL | Mark |
|---|---|---|---|
| Auto-reconnect | "Clients will reconnect if the connection is closed"; default delay implementation-defined ("a few seconds"); `retry:` field sets ms | https://html.spec.whatwg.org/multipage/server-sent-events.html , https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events | [V] |
| Last-Event-ID | sent as request header on reconnection when last event ID non-empty (set via `id:` field) | WHATWG §9.2.3-9.2.4 (MDN page does not mention the header) | [V] |
| Stop reconnecting | HTTP 204 (non-200 fails connection, no retry); Content-Type must be `text/event-stream` | WHATWG | [V] |
| 6-connection limit | Not over HTTP/2: limit "per browser + domain", "very low number (6)", "Won't fix" in Chrome/Firefox; HTTP/2 streams negotiated (default 100) | MDN Using SSE | [V] |
| withCredentials | only `EventSourceInit` member; default false; true -> credentials mode "include" | WHATWG; https://developer.mozilla.org/en-US/docs/Web/API/EventSource/EventSource | [V] |
| Custom headers | spec defines no API for request headers (only Accept, Last-Event-ID) -> no `Authorization: Bearer` | WHATWG | [V] |
| Keep-alive | comment line (`:`) "every 15 seconds or so" vs proxies dropping idle connections | WHATWG §9.2.7; MDN note | [V] |

### C2. Hosting timeouts for long-lived responses

| Host | Limit | Source URL | Mark |
|---|---|---|---|
| Vercel Functions (Node, Fluid) | max duration incl. streamed responses: Hobby 300 s; Pro/Ent default 300 s, max 800 s (1,800 s beta) -> 504 | https://vercel.com/docs/functions/limitations | [V] |
| Vercel Edge runtime | must start response within 25 s; can stream up to 300 s | same | [V] |
| Cloudflare proxy | **Proxy Read Timeout 125 s** (not 100 s) -> 524; Enterprise can raise to 6,000 s; Proxy Idle Timeout 900 s; client keep-alive/HTTP2 idle 400 s; docs suggest status polling for long processes | https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/ , https://developers.cloudflare.com/fundamentals/reference/connection-limits/ | [V] |
| Railway | HTTP requests up to **15 min** if data keeps flowing, closed after 5 min with no data; idle HTTP/1.1 keep-alive 60 s; WebSockets exempt; 10,000 concurrent conns/service; HTTP/2 supported; SSE not mentioned | https://docs.railway.com/networking/public-networking/specs-and-limits | [V] |
| Render | no max duration for WebSockets; connections end on deploy (SIGTERM, 30 s default up to 300 s shutdown); keepalives recommended; HTTP request/SSE timeout not stated; Free web services spin down after 15 min idle | https://render.com/docs/websocket , https://render.com/docs/web-services , https://render.com/docs/free | [V] (SSE/HTTP timeout [NE]) |
| Fly.io | Fly Proxy "doesn't close idle WebSocket connections"; closes with 1012 on proxy restart or autostop; `http_options.idle_timeout` configurable (example 600), default not stated; `auto_stop_machines` default "off" | https://docs.fly.io/networking/websockets , https://docs.fly.io/reference/configuration | [V] (default idle timeout [NE]) |

## Recommendations [I]

**A. Database + queue [I].** At 100-1,000 cases/month x 9 jobs (<= ~9k jobs/mo) and a few GB, load is tiny; the deciding factors are no surprise pauses/expiry, backups, and one fewer service. Use plain Postgres + **pg-boss** (DLQ, retries, cron, concurrency policies, typed, no Redis) — Graphile Worker is an equally good fit if you prefer LISTEN/NOTIFY latency, but it has no explicit DLQ. Skip BullMQ+Redis (an extra service with nothing gained at this scale). Host: **Supabase Pro ($25)** if you will use its Auth (incl. Solana Web3 sign-in) and Realtime; otherwise **Neon Launch (~$15 example)** or **Render $6-19 + $0.30/GB** next to the API. Avoid free tiers for production data: Supabase Free pauses after 1 week and has no backups, Render Free deletes at 30+14 days, Neon Free suspends after 5 min (cold start) with 6 h PITR. Queue workers should connect directly (session mode) rather than through a transaction-mode pooler. Fly MPG ($38+) and RDS (~$12 + storage, more ops) are not cheaper for 2 devs.

**B. Auth [I].** Implement SIWS server-side with `verifySignIn` from `@solana/wallet-standard-util` + a server-issued single-use nonce (store in Postgres with short TTL) and check domain/uri/issuedAt yourself; it is a message signature only. For email, either Supabase Auth (gives both magic link and Solana in one; must configure custom SMTP because built-in is 2 emails/h) or Better Auth magic-link plugin + your own SIWS endpoint (no official Solana plugin found). Clerk (50k MRU free, Solana supported) is the hosted alternative; Privy/Dynamic are priced for embedded-wallet products ($249-299/mo past small free tiers) — overkill. For a frontend on another domain, prefer **putting the API on a subdomain of the frontend's registrable domain** so session cookies are same-site; if that is impossible, use short-lived bearer tokens for fetch and pass a short-lived, single-use token in the SSE URL (EventSource cannot set headers), because third-party cookies may be blocked regardless of SameSite=None.

**C. Status delivery [I].** Start with **polling** (e.g. GET /cases/:id every 2-5 s while any job is running, stop when done): simplest, cache-able, works through Cloudflare (125 s read timeout), Vercel limits and any auth scheme. ~9 jobs that take seconds-to-minutes don't need push. If you add SSE later: run it on a long-lived container host (Railway: max 15 min per request even with data flowing -> rely on auto-reconnect + `Last-Event-ID`; Render/Fly: no stated SSE cap), send `:` keep-alives every 15 s, serve over HTTP/2 to avoid the 6-connection cap, and close the stream when the case finishes. Don't host SSE on Vercel functions (300-800 s caps). Supabase Realtime is a third option if you choose Supabase (RLS-authorised, WebSocket, 200/500 concurrent conns).

## Could not confirm

- Render: HTTP request / SSE response timeout for web services [NE] (render.com/docs/web-services, /docs/websocket).
- Fly.io: default `idle_timeout` for HTTP connections through Fly Proxy and SSE-specific behaviour [NE].
- Railway Postgres: default connection limit and which plans get volume backups; no PITR found [NE].
- Supabase: whether Free projects can choose any region; pgmq retry semantics beyond "visibility window" [NE].
- Graphile Worker: explicit dead-letter feature; pooler (PgBouncer) compatibility note [NE].
- BullMQ PostgreSQL backend maturity (not labelled stable or beta) and first version that shipped it [NE].
- Better Auth: any official Solana/SIWS plugin [NE]; Clerk: whether Solana Web3 is on the free Hobby tier [NE]; Dynamic: which plans include email / Solana login [NE].
- AWS RDS pricing page tables did not render (PAGE DID NOT LOAD fully: https://aws.amazon.com/rds/postgresql/pricing/); prices taken from AWS's official Price List API file instead; RDS Proxy / PITR details not researched [NE].
- docs.privy.io and authjs.dev hit a fetch-tool rate limit once; re-read via curl text extraction (same official URLs).
- The "Cloudflare 100 s" figure in the brief: official docs now say 125 s.
