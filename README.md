# Sniffer

Sniffer researches a Solana token and shows what each claim rests on. Paste a mint and it builds a case in
modules (token overview, holders, security, deployer research, funding trace, social history, summary). Each line
is tagged as a fact, an indication or a hypothesis, and links to the transaction or account it was read from.
Sniffer never gives a verdict: it says what the chain shows, what it does not show, and what was not read.

- `api/`: the backend (TypeScript, NestJS on Fastify, Postgres, Redis, BullMQ). See `api/CLAUDE.md` and `docs/backend/`.
- `web/`: the front (React 19 + Vite).
- `docs/`: product spec, technical docs and decisions (`docs/backend/decisions/`).

## Long Tail hackathon (CoinGecko API): what is new since December 1

Track: Analytics, Data & Media. The submission is one feature, built from 2026-12-02 on branch
`feat/launch-track-record` ([pull request #2](https://github.com/MzzuMrz/sniffer/pull/2) holds the whole diff).
Everything else in this repository predates December 1. That includes reading any Solana token
(`feat/universal-tokens`, ADR 0036), which was written in November and committed separately.

**What it adds: what happened to every token the deployer launched before.** Sniffer already found a deployer's
earlier pump.fun launches and what the deployer did with each allocation. It could not say what happened to
each market afterwards. The deployer module showed "peak: not read" on every row, and every case listed
"Peak market cap of each earlier launch: no source of past prices" under *Still to check*. With CoinGecko's
onchain data, for the token and each of up to 20 earlier launches:

- **Peak market cap and its day:** the highest daily high × today's supply, read from the mint account.
- **Market cap now:** the price in the deepest pool × the same supply.
- **How long it kept trading:** the last day whose volume reached 1% of the launch's busiest day, so a stray
  dust trade does not count as trading. Each row says "last active 2026-11-14 · 2 days after launch",
  "last active on launch day" or "still trading".
- **A finding in the summary, as an indication, never a verdict.** For example, on a real serial deployer:
  > In 17 of its 20 earlier launches with a market history, trading faded within 7 days of creation, by
  > CoinGecko's daily volumes. The highest peak among them was $74.7K (SpongeBob, 2026-11-09).

  It always carries its alternative: *"Most launchpad tokens stop trading within days, whoever creates them;
  this measures each market, not the deployer's intent."*
- **Two profile rows in Deployer research:** "Earlier launches' best peak" and "Still trading after 7 days
  (3 of 20 earlier launches)".
- **The token's own peak** in the overview, as a note next to its market cap.
- **The same data in the PDF report,** on each launch line.

Design and limits are in [ADR 0037](docs/backend/decisions/0037-launch-track-record.md). The contract change
(an optional `launches[].active`, API 1.9.0) is C33 in `docs/backend/contract-changes.md`.

### How the CoinGecko API is used

The onchain endpoints of the Pro API (`pro-api.coingecko.com/api/v3/onchain/…`):

| Endpoint | What for |
| --- | --- |
| `networks/solana/pools/multi/{addresses}` | Which of the launches' pools CoinGecko lists, up to 30 per call. Their price and reserve give the market cap now |
| `networks/solana/pools/{pool}/ohlcv/day?currency=usd&limit=1000` | Daily candles of each pool since launch: the peak and the active days |
| `networks/solana/tokens/{mint}/pools` | The pools of a token that is not a pump.fun coin (the top 3 by liquidity) |

- **No search for pump.fun coins.** Their pools are derived, not searched. CoinGecko lists a pump.fun bonding
  curve as a `pump-fun` pool at the curve's own address, and the PumpSwap pool as a `pumpswap` pool at the
  canonical PDA. Sniffer derives both addresses from the mint, so one `pools/multi` call says which exist, and
  then one candle call per existing pool. A real serial deployer with 20 earlier launches took 26 calls in total.
- **One series per token.** The curve's and the pool's candles are merged by day: the higher high and the
  summed volume. A failed pool leaves its token without a history rather than with a partial peak.
- **Off by default.** It is behind `COINGECKO_ENABLED`, and the key travels in a header, never in a URL or a
  log. Off, or without a key, nothing is sent to CoinGecko and the rows say "not read", as before.
- **Within CoinGecko's terms** (read 2026-12-02, recorded in ADR 0020):
  - Raw answers are deleted 24 hours after they were read.
  - The data is attributed next to where it is shown: "data provided by CoinGecko" in each note, and
    "Powered by CoinGecko" linked under the module and in the PDF.

Data provided by [CoinGecko](https://www.coingecko.com/).

### How Solana is used

Everything else is read from Solana mainnet through Helius:

- **The deployer:** the signer of the pump.fun `create` instruction, or, for any other token, the transaction
  that initialized the mint.
- **Its earlier launches:** its `create` instructions, read with Helius parsed events.
- **What it did with each allocation:** its buys and sells.
- **The supply behind every market cap:** each mint account, read in one `getMultipleAccounts` call for up to 100
  mints. A token whose supply was burned shows its real market cap: one test token's supply is 964M, not 1B.
- **The pools:** the pump.fun bonding curve and the canonical PumpSwap pool, derived as program addresses.

### Run it

Requirements: Node 22+, pnpm, Docker.

```sh
cp api/.env.example api/.env    # fill HELIUS_API_KEY and COINGECKO_API_KEY
DATA_MODE=live COINGECKO_ENABLED=true scripts/dev.sh
# API on :8787, web on http://127.0.0.1:5180. Paste a pump.fun mint and open Deployer research.
```

`scripts/dev.sh` with no variables runs the demo: one fictional case, no keys needed. The feature does not show
there, because its figures would not be CoinGecko's.

Checks: `cd api && pnpm services:up && pnpm verify` runs typecheck, lint, all tests on a real Postgres and Redis,
the build and the contract check. The CoinGecko tests replay real answers recorded on 2026-12-02 for four
pump.fun launches: one that faded on the curve, two that migrated to PumpSwap, and one with two days of trades.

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
