# Sniffer

**The token is new. The creator isn't.**

Sniffer is a research tool for people who write about Solana launches. A case shows what a token's creator did before, what happened in the markets of their earlier launches, and which transactions support each finding. Solana supplies the mint, creator and transaction evidence. CoinGecko supplies the price and volume history that makes launches comparable.

**[Live app](https://sniffer.mmrzz.com) · [Open a real case as a guest](https://sniffer.mmrzz.com/?case=ifcred9501am#deployer) · [Recorded runs](https://sniffer.mmrzz.com/#proof)**

Long Tail · **Analytics, Data & Media**. The entry is the creator market track record and its companion launchpad survival study, built on the existing Sniffer case engine.

## What one case shows

The [public case](https://sniffer.mmrzz.com/?case=ifcred9501am#deployer) was read on 13 Dec 2026 at 23:33 UTC. Its token launched on 6 Dec. The address that created it had 15 earlier pump.fun launches on record.

- **Solana: who launched, and what they did.** In 8 of 15 earlier launches the address sold its entire allocation within 24 hours. The eight rows that show an allocation-sized sale place it 10 to 56 seconds after launch. Sniffer labels the pattern an indication. It describes past behaviour and says nothing about intent.
- **CoinGecko: what the market did next.** Two of those launches look alike on Solana, with allocation-sized sales 15 and 17 seconds after launch. Their pool histories differ. `:3` had its last active day 41 days after launch and an estimated peak of $2.07M. `Ike` had its last active day 9 days after launch and an estimated peak of $39K.
- **A claim you can check.** E-63 records 8.03574656 SOL reaching the creator address 16 minutes before the token was created. The record opens [the transaction on Solscan](https://solscan.io/tx/4xEz2QBQhdwxdL8bHrXnGdTGZc9xWkBj1hjL8uVZH5qwnmNvqYEL9axsPYgDY3yw9rjBEu5spframNQtPvHaHvfb).

## Evaluate in 60 seconds

Use a private window. Nothing asks for a wallet.

| Time | Do | You should see | You can check |
| --- | --- | --- | --- |
| 0–10 s | Open the [real case in Deployer](https://sniffer.mmrzz.com/?case=ifcred9501am#deployer). | `not signed in`, the read date `2026-12-13 23:33 UTC`, and **Pattern across launches** with 8 of 15 labelled `indication`. | The module header credits `Data by Coingecko API` beside the Solana sources. |
| 10–30 s | Scroll to **Earlier launches · first 30 days**. Compare `:3` with `Ike`. | Allocation-sized sales 15 s and 17 s after launch. Estimated peaks of $2.07M and $39K. Last active 41 and 9 days after launch. | **pool ↗** opens that market on GeckoTerminal. |
| 30–45 s | Back at the top, click **[E-63]** beside **Funded before launch**. | The transfer of 8.03574656 SOL on 2026-12-06 at 22:16 UTC, under **VERIFY IT YOURSELF**. | The Solscan link shows the same signature, amount and time. **Overview** dates the token's creation to 22:32 UTC. |
| 45–60 s | Click **export PDF** and choose the forensic report, or open the [dated study record](https://sniffer.mmrzz.com/proof/study.json). | A PDF download. On 15 Dec 2026 it had 92 pages. | **Appendix D / Evidence** lists 386 cited records with explorer links. The study record holds the 158 followed tokens behind its figures. |

<table>
<tr>
<td><img src="docs/hackathon/screenshots/creator.png" alt="Public Sniffer case showing the deployer profile and the pattern across launches" width="420"><br><sub>Deployer. The pattern across 15 earlier launches carries its evidence level, and E-63 sits beside the funding row.</sub></td>
<td><img src="docs/hackathon/screenshots/markets.png" alt="Earlier launches with 30-day charts, estimated peaks and creator sale timings" width="420"><br><sub>Earlier launches. Read the sale timing under each row, then the estimated peak, the 30-day chart and the last active day beside it.</sub></td>
</tr>
<tr>
<td><img src="docs/hackathon/screenshots/track-record.png" alt="Profile rows counting earlier launches still trading after 7 and 30 days" width="420"><br><sub>Market track record. 10 of 14 earlier launches still traded after 7 days and 4 of 11 after 30. Each count keeps its own denominator.</sub></td>
<td><img src="docs/hackathon/screenshots/evidence.png" alt="Evidence drawer for record E-63 with its Solscan link" width="420"><br><sub>E-63. The funding transfer with its Solscan link and a citation ready to copy.</sub></td>
</tr>
</table>

Signed-out captures of the deployed app on 15 Dec 2026, build `c2d8779f`. Market data in them is provided by [CoinGecko API](https://www.coingecko.com/en/api) through its onchain data service, [GeckoTerminal](https://www.geckoterminal.com/).

## How CoinGecko API is used

CoinGecko answers what Solana cannot: what the market did after each launch. A researcher can separate launches whose creator activity looks identical, and see whether a market outlived its creator's sales. In the public case the best estimated peak among the earlier launches is dated 18 Nov 2026, a month after that launch's observed creator sales. Sniffer uses the Pro API server-side, with the key in an HTTP header.

| Onchain endpoint | Use |
| --- | --- |
| `networks/solana/pools/multi/{addresses}` | Batch-resolve pump.fun curves and canonical PumpSwap pools. |
| `networks/solana/tokens/{mint}/pools` | Find the leading liquidity pools when pool addresses are unknown. |
| `networks/solana/pools/{pool}/ohlcv/day` | Merge observed UTC-day highs and volumes for the case and earlier launches. |
| `networks/solana/pools/{pool}/ohlcv/hour` | Align the study's activity windows to hours since creation. |
| `pools/megafilter`, `networks/solana/tokens/multi/{mints}` | Capture young pools in the study's other cohorts and inspect graduation where available. |

The peak estimate multiplies the highest observed daily high by mint supply at the time of the supply read. The latest estimate uses the deepest covered pool's quote and that supply. Daily volume must reach 1% of the busiest observed day to count as active. The mini-charts show daily highs relative to the peak within a 30-day display window. Failed or truncated histories leave explicit gaps. Current supply can differ from historical circulating supply, and covered pools can miss trading elsewhere. [Case methodology](docs/backend/decisions/0037-launch-track-record.md) · [Study methodology and original trial](docs/hackathon/methodology.md)

## How Solana is used

Solana answers who launched a token and what they did, in a form a reader can open. Sniffer reads mainnet through Helius. It resolves mint accounts, token authorities and supply, decodes launch instructions and parses creator buys, sales and transfers. Each earlier launch is a pump.fun create instruction that the creator address signed. The pump.fun census reads an onchain launch source so its denominator includes mints with zero trades. Stable evidence IDs lead to transaction signatures. A shared funder or timing pattern comes with a caveat. Creating a new live case requires wallet sign-in and is subject to the analysis quota. Reading an existing public case is open.

## Architecture

```mermaid
flowchart LR
    Judge["Judge browser"] --> Tunnel["Cloudflare Tunnel"]
    Tunnel --> Nginx["Nginx · web and /api"]
    Nginx --> Web["React + Vite · case UI and PDF"]
    Nginx --> API["NestJS + Fastify"]
    API --> PG[("PostgreSQL · builds and evidence")]
    API --> Redis[("Redis · BullMQ")]
    Redis --> Workers["Case workers"]
    Workers --> Solana["Helius · Solana mainnet"]
    Workers --> Market["CoinGecko · onchain markets"]
    Workers --> PG
```

## Run from a clean clone

Use Node 22.13+ and pnpm 10.17.1. The static example needs neither a provider key nor Docker.

```sh
git clone https://github.com/MzzuMrz/sniffer.git
cd sniffer
pnpm --dir web install --frozen-lockfile
pnpm --dir web build
pnpm --dir web preview --host 127.0.0.1
```

Open `http://127.0.0.1:4173/?case=0142`. Case 0142 is fictional and exists to show the application flow.

The recorded proof replays real provider responses without network calls.

```sh
pnpm --dir api install --frozen-lockfile
pnpm --dir api build
node scripts/proof/prepare.mjs
node scripts/proof/verify.mjs
```

For the full API, copy [`api/.env.example`](api/.env.example) to `api/.env`. PostgreSQL and Redis use the local Compose defaults. Keep `STUDY_ENABLED=false` for case evaluation.

| Path | What it demonstrates | Your own credentials |
| --- | --- | --- |
| Production | Public, dated real cases and live API integration. The current production study has no published snapshot through its API. | None |
| Static example, commands above | Fictional case 0142 and the real application flow. | None |
| Recorded proof, commands above | A dated four-hour pump.fun trial and four independent market replays. | None |
| Full API in demo mode, `DATA_MODE=demo scripts/dev.sh` | The same flow served by the API on port 5180. | None. Needs Docker |
| Live reads, `DATA_MODE=live` | New cases read from mainnet, with market history. | `HELIUS_API_KEY`, plus `COINGECKO_API_KEY` with `COINGECKO_ENABLED=true` |

## Built during Long Tail

The token case engine, public case access and creator transaction research existed in November. During the December window we added [CoinGecko market track records for creator launches](https://github.com/MzzuMrz/sniffer/commit/35a56ed) on 2 Dec and the [launch-survival study with dated cohorts and small multiples](https://github.com/MzzuMrz/sniffer/commit/3fd9bb4) on 3 Dec. [The recorded proof package](https://github.com/MzzuMrz/sniffer/commit/6d12fdc) from 9 Dec makes those additions inspectable offline. Build-pinned reports and evidence accounting are supporting work.

Coverage is bounded by provider availability, history windows and case budgets. A wallet is an onchain address, and ownership or intent can remain unknown. Read dates and coverage gaps travel with the evidence. Sniffer is a read-only research tool.

[Source and limitations guide](web/public/proof/reproduce.html) · [Demo script](docs/hackathon/demo-script.md) · [Historical promo film](docs/hackathon/archive/threadline-film.md) · [Long Tail track](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/)
