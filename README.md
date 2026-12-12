# Sniffer

Sniffer researches a Solana token and shows what each claim rests on. Paste a mint and it builds a case in
modules (token overview, holders, security, deployer research, funding trace, social history, summary). Each line
is tagged as a fact, an indication or a hypothesis, and links to the transaction or account it was read from.
Sniffer never gives a verdict: it says what the chain shows, what it does not show, and what was not read.

- `api/`: the backend (TypeScript, NestJS on Fastify, Postgres, Redis, BullMQ). See `api/CLAUDE.md` and `docs/backend/`.
- `web/`: the front (React 19 + Vite).
- `docs/`: product spec, technical docs and decisions (`docs/backend/decisions/`).

## Long Tail hackathon (CoinGecko API)

Track: Analytics, Data & Media. **Hosted demo: https://sniffer.mmrzz.com**

The study asks one question: **how long do Solana launchpad tokens keep trading, and does it depend on
who launched them?** Solana says who launched what. CoinGecko says what happened to each market. Sniffer joins
the two, and every figure keeps its source and the date it was read.

### Inspect it in 28 seconds, no wallet

The hosted interactive case is fictional. The real API is not hosted there. This proof package makes the
existing live-data features inspectable without a permanent API or provider key.

1. Open the site's **recorded runs** section (`/#proof`) and watch the 28-second proof reel with Spanish text and an original score.
2. Inspect the dated study capture, then the token behind its day-7 figure. Download the snapshot and all
   158 derived token outcomes to check the count.
3. Inspect four independent market histories replayed from real responses recorded on December 2, and the
   PDF drawn with the same chart renderer as the case report. No shared deployer is claimed.
4. Open fictional case 0142 with `e`, follow a finding to its evidence and export its separate PDF with `x`.

**In this branch:** [three captures, video, PDFs and data](web/public/proof/),
[reproduction commands](scripts/proof/README.md), and a [public source-and-limits guide](web/public/proof/reproduce.html).
The hosted recordings appear after this branch is deployed; the existing live link currently serves the demo.

| Proof | What it establishes | Limit |
| --- | --- | --- |
| [Study capture](web/public/proof/study.png) and [snapshot](web/public/proof/study.json) | The implemented study renders a real, dated pipeline result | Four counted hours; not representative of a launchpad |
| [Underlying token](web/public/proof/tokens.png) | A statistic opens the actual token and its pool | Other captured launchpads have no followed outcomes; creator lookbacks are incomplete |
| [Market replay](web/public/proof/markets.png) and [derived values](web/public/proof/markets.json) | Existing readers reproduce peaks and activity from eight stored responses; zero provider calls | Four independent markets, not a complete case or shared-deployer claim |
| [Technical PDF](web/public/proof/markets-replay.pdf) | Existing PDF writer and case report chart renderer draw those histories | Explicitly a replay sheet |
| [Example PDF](web/public/proof/demo-case.pdf) | The complete existing case exporter works on case 0142 | Every token and address in this report is fictional |

The [manifest](web/public/proof/manifest.json) records source and artifact hashes, the code baseline and the
location of every figure in the data. The [transcript](web/public/proof/transcript.txt) is readable without video.

Release commands, submission fields and approval steps: [hackathon release notes](docs/backend/hackathon-release.md).

### What CoinGecko and Solana each contribute

| | Solana, read through Helius | CoinGecko's onchain API |
| --- | --- | --- |
| **Answers** | Who launched what, and when | What happened to each market afterwards |
| **Gives** | Every pump.fun launch of an hour, with its creator's wallet | Price and volume candles of each pool since launch |
| | The deployer of a token and its earlier launches | The peak, its day, and how many days the token kept trading |
| | What the deployer did with each allocation | The price now, and whether the token graduated |
| | The supply of each mint | The young pools of the other four launchpads (megafilter) |
| **Cannot give** | A market's history: no candles, no peak, no volume per day | Who launched a token, or the launches nobody ever bought |

Neither is enough alone. Without CoinGecko, every earlier launch showed "peak: not read" and there was no
study. Without the chain, the count misses the launches with no trade and nothing ties a market to its creator.
Two figures need both: a market cap is CoinGecko's price × the supply read from the chain, and survival by
deployer is CoinGecko's trading days grouped by the creator the chain names.

### What is new since December 1

Three pieces, written from 2026-12-02 on. [Pull request #2](https://github.com/MzzuMrz/sniffer/pull/2) and
[pull request #4](https://github.com/MzzuMrz/sniffer/pull/4) hold those implementation changes. Reading any Solana token (ADR 0036) was written in November and
committed separately. This review branch combines the December 9 presentation and proof package with
the forensic accounting and build-pinned report improvements (ADR 0040).

#### 1. Launchpad survival, a public study (`/launchpads`)

How long launches keep trading, by launchpad: pump.fun, letsbonk.fun, Raydium LaunchLab, Meteora DBC and Bags.
The page needs no wallet and no session.

- **pump.fun launches are counted on chain, every one.** Each `create` passes through pump.fun's mint
  authority, so reading that account's transactions gives every launch of an hour, with its creator. The
  denominator is a fact of the chain, including the launches nobody ever bought.
- **A sample is followed with CoinGecko.** A launch is followed when a hash of its mint falls under the
  launchpad's rate, so the sample is uniform, does not depend on how the token did, and can be reproduced.
- **Each followed token is read at 1, 7 and 30 days of age:**
  - whether it still trades: a day counts when its volume reaches 1% of the launch's busiest day, so a stray
    dust trade does not count as trading;
  - its peak market cap and the day of the peak;
  - whether it graduated from the launchpad;
  - the shape of its first 30 days.
- **The other four launchpads are captured from megafilter while their pools are young,** every hour. Their
  cohort is what CoinGecko lists: it leaves out launches with no trade, and the page says so. To compare like
  with like, pump.fun is also shown over the tokens that traded.
- **First-time wallets against serial launchers** (pump.fun): survival by how many tokens the creator's wallet
  launched in the 7 days before, in bands of 0, 1 to 9 and 10 or more. The page states that a new wallet is not
  a new person.
- **Every share carries its 95% Wilson interval.** Below 30 tokens the page says "too few" instead of a
  percentage.
- **Every figure opens the tokens behind it,** each with its pool on GeckoTerminal and its Sniffer case when
  there is one.
- **Pictures are dated and never overwritten.** `/launchpads?at=YYYY-MM-DD` is a permalink: a shared link keeps
  its numbers.

**Why the count comes from the chain.** Megafilter alone gives a biased cohort. Measured on 2026-12-03:

| What was measured | Result |
| --- | --- |
| One hour of pump.fun launches, counted on chain | 1,122 |
| The same hour, listed by megafilter | 1,063 (94.7%) |
| The 30 missing launches that were checked | all on CoinGecko with zero reserve and no trades |
| Meteora DBC pools created in one hour, listed 2 days later | 107 |
| The same kind of window, listed 14 days later | 0 |

A cohort taken from megafilter weeks later holds only survivors, so survival at 7 and 30 days comes out
inflated. Sniffer counts pump.fun on chain and captures the other launchpads within hours of creation.

**A first trial, not a result.** One run on a separate database, read on 2026-12-03:

- 6,285 pump.fun launches counted on chain (Helius) for four hours of 2026-11-20.
- 158 followed, and 150 of them had at least one day of real trading (CoinGecko's hourly volumes).
- 1 of those 150 was still trading at day 7: 0.7%, with a 95% interval of 0.1% to 3.7%.

Four hours are too few to speak for a launchpad. `STUDY_FROM=2026-11-01` is the configured starting point,
not a claim that the full period has been counted. The snapshot also lacks a complete seven-day creator
lookback; its deployer buckets are not evidence for a first-time-versus-serial comparison.

Method and limits are in [ADR 0038](docs/backend/decisions/0038-launch-survival-study.md). The two public
routes (`GET /launch-survival` and `GET /launch-survival/tokens`, API 1.10.0) are C34 in
`docs/backend/contract-changes.md`.

#### 2. Each earlier launch as a small chart

Deployer research draws every earlier launch of the deployer as a small chart of its first 30 days: the curve,
a dot on the peak, a mark on day 7, and "last active day N" or "still trading", with a link to the pool. The
PDF report carries the same chart on each launch line. The series is stored as thousandths of the peak, a
derived shape, never as CoinGecko's prices (C35).

#### 3. What happened to every token the deployer launched before

Sniffer already found a deployer's earlier pump.fun launches and what the deployer did with each allocation. It
could not say what happened to each market afterwards: every row showed "peak: not read". With CoinGecko's
onchain data, for the token and each of up to 20 earlier launches:

- **Peak market cap and its day:** the highest daily high × today's supply, read from the mint account.
- **Market cap now:** the price in the deepest pool × the same supply.
- **How long it kept trading:** each row says "last active 2026-11-14 · 2 days after launch", "last active on
  launch day" or "still trading".
- **A finding in the summary, as an indication, never a verdict.** For example, on a real serial deployer:
  > In 17 of its 20 earlier launches with a market history, trading faded within 7 days of creation, by
  > CoinGecko's daily volumes. The highest peak among them was $74.7K (SpongeBob, 2026-11-09).

  It always carries its alternative: *"Most launchpad tokens stop trading within days, whoever creates them;
  this measures each market, not the deployer's intent."*
- **Profile rows in Deployer research:** "Earlier launches' best peak", "Still trading after 7 days" and
  "Still trading after 30 days".

Design and limits are in [ADR 0037](docs/backend/decisions/0037-launch-track-record.md).

### How the CoinGecko API is used

The onchain endpoints of the Pro API (`pro-api.coingecko.com/api/v3/onchain/…`):

| Endpoint | What for |
| --- | --- |
| `pools/megafilter` | The study's cohorts of letsbonk.fun, LaunchLab, Meteora DBC and Bags: the pools of one dex created in a window of hours, read while they are young |
| `networks/solana/tokens/multi/{addresses}` | `launchpad_details` of those tokens: whether each one graduated |
| `networks/solana/pools/multi/{addresses}` | Which pools CoinGecko lists, up to 30 per call. Their price and reserve give the market cap now |
| `networks/solana/pools/{pool}/ohlcv/hour` | The study's candles: days are counted from the token's creation, not by calendar day |
| `networks/solana/pools/{pool}/ohlcv/day?currency=usd&limit=1000` | A case's candles since launch: the peak and the active days |
| `networks/solana/tokens/{mint}/pools` | The pools of a token that is not a pump.fun coin (the top 3 by liquidity) |

- **No search for pump.fun coins.** CoinGecko lists a pump.fun bonding curve as a `pump-fun` pool at the
  curve's own address, and the PumpSwap pool as a `pumpswap` pool at the canonical PDA. Sniffer derives both
  addresses from the mint, so one `pools/multi` call says which exist, and then one candle call per existing
  pool. A real serial deployer with 20 earlier launches took 26 calls in total.
- **One series per token.** The curve's and the pool's candles are merged by day: the higher high and the
  summed volume. A failed pool leaves its token without a history rather than with a partial peak.
- **A budget of its own.** The study has daily caps for CoinGecko calls and for Helius credits, and it asks in
  small batches, so cases keep their room in the shared rate limit.
- **Off by default.** It is behind `COINGECKO_ENABLED`, and the key travels in a header, never in a URL or a
  log. Off, or without a key, nothing is sent to CoinGecko and the rows say "not read".
- **Within CoinGecko's terms** (read 2026-12-02, recorded in ADR 0020):
  - Raw answers are deleted 24 hours after they were read.
  - Only derived values are kept (peak, last active day, graduation, a shape in thousandths of the peak), each
    with its source and the date it was read.
  - The data is attributed next to where it is shown: "Powered by CoinGecko", linked, and "On-chain data
    provided by GeckoTerminal".

Data provided by [CoinGecko](https://www.coingecko.com/).

### How Solana is used

Everything else is read from Solana mainnet through Helius:

- **Every pump.fun launch of an hour:** the transactions of pump.fun's mint authority
  (`TSLvdd1pWpHVjahSpsvCXUbgwsL3JAcvokwaKt1eokM`), read with `getTransactionsForAddress` in pages of 100. Each
  `create` gives the mint, the creator that signed, the signature and the time. A day is 27,000 to 48,000
  launches (measured 2026-12-03).
- **The deployer of a case:** the signer of the pump.fun `create` instruction, or, for any other token, the
  transaction that initialized the mint.
- **Its earlier launches:** its `create` instructions, read with Helius parsed events.
- **What it did with each allocation:** its buys and sells.
- **The supply behind every market cap:** each mint account, read in one `getMultipleAccounts` call for up to
  100 mints. A token whose supply was burned shows its real market cap: one test token's supply is 964M, not 1B.
- **The pools:** the pump.fun bonding curve and the canonical PumpSwap pool, derived as program addresses.

### Run it

Requirements: Node 22+, pnpm, Docker.

```sh
cp api/.env.example api/.env    # fill HELIUS_API_KEY and COINGECKO_API_KEY
DATA_MODE=live COINGECKO_ENABLED=true scripts/dev.sh
# API on :8787, web on http://127.0.0.1:5180. Paste a pump.fun mint and open Deployer research.
```

For the survival study, one pass by hand:

```sh
cd api
DATA_MODE=live COINGECKO_ENABLED=true STUDY_ENABLED=true pnpm study:run --count --hours 1 --follow --snapshot
# then open http://127.0.0.1:5180/launchpads
```

It counts the first uncounted hour from `STUDY_FROM` (2026-11-01), follows the sample and saves a picture. In
the trial, four hours of launches cost 694 Helius credits and about 770 CoinGecko calls. With
`STUDY_ENABLED=true` in `api/.env` the hourly job runs by itself and spends up to its daily caps
(`STUDY_DAILY_CREDITS`, 15,000 Helius credits by default), so set it only when you mean to.

`scripts/dev.sh` with no variables runs the demo, the same build as the live site: one fictional case, no keys
needed.

Checks: `cd api && pnpm services:up && pnpm verify` runs typecheck, lint, all tests on a real Postgres and
Redis, the build and the contract check. `pnpm test:e2e` runs the built site against the API in Chromium. The
CoinGecko tests replay real answers recorded on 2026-12-02 for four pump.fun launches: one that faded on the
curve, two that migrated to PumpSwap, and one with two days of trades.

## The promo film (`src/`, `out/`)

Made when Sniffer was still called Threadline.
A procedural motion-graphics promo for Threadline, made with Python (numpy + Pillow) and ffmpeg. Every frame and every sound comes from code, so the ASCII logo comes out exactly the same in every frame and every export.

### Deliverables (`out/`)

| File | What it is |
|---|---|
| `threadline_promo_30s_1080p.mp4` | final video, 1920x1080, 30 fps, H.264 CRF 12 + AAC 320k, 30.000 s, -16 LUFS |
| `logo/threadline_lockup_white-on-black_3840x2160.png` | lockup (mark + wordmark + tagline), 4K |
| `logo/threadline_lockup_white-on-black_2048.png` / `_white_transparent_2048.png` | square lockup, on black / transparent |
| `logo/threadline_mark_white-on-black_2048.png` / `_white_transparent_2048.png` | mark only |
| `logo/*.svg` | vector versions: glyphs converted to outlines, pixels as rects, so no fonts are needed |
| `logo/threadline_mark.txt` | the mark as plain ASCII (42 x 30) |
| `music/` | score and final mix, see `MUSIC_ATTRIBUTION.md` |

### Rebuild

```
cd src
python build.py                  # everything (~25 s)
python render.py stills 11.9 24.5 # inspect single frames  -> out/frames_check/
python render.py sheet            # contact sheet, 1 frame per second
python logo.py                    # print the mark as text
```

Requirements: Python 3.11+, `numpy`, `pillow`, `scipy`, `fonttools`, and `ffmpeg` on PATH.

### Where to edit

| To change... | Edit |
|---|---|
| copy (headlines, captions, tagline) | `src/timeline.py` |
| timing (everything sits on the 110 BPM grid, `b(n)` = beat n) | `src/timeline.py` |
| the fictional case data (addresses, tables, timeline, evidence) | `src/data.py` |
| the logo geometry or the character ramps | `src/logo.py` (`BRACKET_A`, `SQUARE`, `RAMPS`) |
| wordmark letters | `src/pixelfont.py` |
| one scene | `src/layers/<scene>.py` (each one has `ACTIVE`, `draw(c, t)` and `events()`) |
| where the brackets travel | `src/layers/brackets.py` (`KEYS`) |
| music arrangement / sound design | `src/audio.py` |

Each layer's `events()` feeds the sound design, so changing a scene's timing also moves its sounds.

### Sequence

| Time | Beat | Scene |
|---|---|---|
| 0.0 to 4.9 | 0 | twelve terminal windows open; "Research shouldn't take twelve tabs." |
| 4.9 to 9.8 | 9 | "Bring the pieces together.": windows tile, collapse into one workspace, threadline name reveal |
| 9.8 to 20.7 | 18 | four demos, 2.73 s each: holder graph, deployer trace, permissions table, account history |
| 20.7 to 25.6 | 38 | "Follow the evidence.": selected transfer expands into an evidence panel |
| 25.6 to 30.0 | 47 | characters assemble into the mark; static lockup from 26.93 s (3.07 s hold) |

The demos tell one fictional case: token GRAIN, its deployer, the funder behind a three-wallet holder cluster, and the subject wallet. All addresses and figures are made up, and the screen says "Illustrative interface · fictional data" throughout.

### Verified

- 900 frames, 30.000 s, 1920x1080, yuv420p
- largest frame-to-frame change in average brightness: 0.5/255 (no flashes)
- final lockup completely still for its last 3.07 s
- integrated loudness -16.1 LUFS, true peak -0.6 dBFS
