# Sniffer

Sniffer helps Solana researchers trace a token from launch to market activity. Open a case to see what the creator did, what happened to their earlier launches, and which transactions support each finding. Solana supplies the mint, creator and transaction evidence. CoinGecko supplies the price and volume history that makes launches comparable.

**[Live app](https://sniffer.mmrzz.com) · [Open a real case as a guest](https://sniffer.mmrzz.com/?case=ifcred9501am#deployer) · [Recorded runs](https://sniffer.mmrzz.com/#proof)**

Long Tail · **Analytics, Data & Media**. The entry is the creator market track record and its companion launchpad survival study, built on the existing Sniffer case engine.

## Evaluate in 60 seconds

1. **0–15 s** · Open the real case in **Deployer**. Read the observed sale pattern and its evidence level. The case opens without a wallet.
2. **15–35 s** · Scroll to **Earlier launches · first 30 days**. Compare the charts, estimated peaks, recorded last active days and creator sales. Open a pool link to inspect its market.
3. **35–50 s** · Back in the creator profile, open **E-63** beside **Funded before launch**. Follow the transaction signature to Solscan.
4. **50–60 s** · Start a PDF export from the case bar, or open the [dated study record](https://sniffer.mmrzz.com/proof/study.json) to inspect the tokens behind a published figure.

<table>
<tr>
<td><img src="docs/hackathon/screenshots/creator.png" alt="Public Sniffer case showing the deployer profile and observed pattern" width="420"></td>
<td><img src="docs/hackathon/screenshots/markets.png" alt="Prior launch charts with data by CoinGecko API" width="420"></td>
</tr>
</table>

Market data in the case screenshots is provided by [CoinGecko API](https://www.coingecko.com/en/api) through its onchain data service, [GeckoTerminal](https://www.geckoterminal.com/). The screens capture a dated public build.

## How CoinGecko API is used

CoinGecko powers the part of the case that follows a market after its launch. Sniffer uses the Pro API server-side, with the key in an HTTP header.

| Onchain endpoint | Use |
| --- | --- |
| `networks/solana/pools/multi/{addresses}` | Batch-resolve pump.fun curves and canonical PumpSwap pools. |
| `networks/solana/tokens/{mint}/pools` | Find the leading liquidity pools when pool addresses are unknown. |
| `networks/solana/pools/{pool}/ohlcv/day` | Merge observed UTC-day highs and volumes for the case and earlier launches. |
| `networks/solana/pools/{pool}/ohlcv/hour` | Align the study's activity windows to hours since creation. |
| `pools/megafilter`, `networks/solana/tokens/multi/{mints}` | Capture young pools in the study's other cohorts and inspect graduation where available. |

The peak estimate multiplies the highest observed daily high by mint supply at the time of the supply read. The latest estimate uses the deepest covered pool's quote and that supply. Daily volume must reach 1% of the busiest observed day to count as active. The mini-charts show daily highs relative to the peak within a 30-day display window. Failed or truncated histories leave explicit gaps. Current supply can differ from historical circulating supply, and covered pools can miss trading elsewhere. [Case methodology](docs/backend/decisions/0037-launch-track-record.md) · [Study methodology and original trial](docs/hackathon/methodology.md)

## How Solana is used

Sniffer reads mainnet through Helius. It resolves mint accounts, token authorities and supply, decodes launch instructions and parses creator buys, sales and transfers. The pump.fun census reads an onchain launch source so its denominator includes mints with zero trades. Stable evidence IDs lead to transaction signatures. A shared funder or timing pattern comes with a caveat. Creating a new live case requires wallet sign-in and is subject to the analysis quota. Reading an existing public case is open.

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
git clone --branch feat/hackathon-ready https://github.com/MzzuMrz/sniffer.git
cd sniffer
pnpm --dir web install --frozen-lockfile
pnpm --dir web build
pnpm --dir web preview --host 127.0.0.1
```

Open `http://127.0.0.1:4173/?case=0142`. For the full API in demo mode, start Docker and run `DATA_MODE=demo scripts/dev.sh`. The web opens on port 5180. For live reads, copy [`api/.env.example`](api/.env.example) to `api/.env` in the clean clone. Set `DATA_MODE=live` and supply your own `HELIUS_API_KEY`. Set `COINGECKO_ENABLED=true` and provide `COINGECKO_API_KEY` for market history. PostgreSQL and Redis use the local Compose defaults. Keep `STUDY_ENABLED=false` for case evaluation.

| Mode | What it demonstrates |
| --- | --- |
| Production | Public, dated real cases and live API integration. The current production study has no published snapshot through its API. |
| Local demo | Fictional case 0142 and the real application flow. |
| Recorded proof | A dated four-hour pump.fun trial and four independent market replays. Reproduce the replay without provider calls. |

```sh
pnpm --dir api install --frozen-lockfile
pnpm --dir api build
node scripts/proof/prepare.mjs
node scripts/proof/verify.mjs
```

## Built during Long Tail

The token case engine, public case access and creator transaction research existed in November. During the December window we added [CoinGecko market track records for creator launches](https://github.com/MzzuMrz/sniffer/commit/35a56ed) and the [launch-survival study with dated cohorts and small multiples](https://github.com/MzzuMrz/sniffer/commit/3fd9bb4). [The recorded proof package](https://github.com/MzzuMrz/sniffer/commit/6d12fdc) makes those additions inspectable offline. Build-pinned reports and evidence accounting are supporting work.

Coverage is bounded by provider availability, history windows and case budgets. A wallet is an onchain address, and ownership or intent can remain unknown. Read dates and coverage gaps travel with the evidence. Sniffer is a read-only research tool.

[Source and limitations guide](web/public/proof/reproduce.html) · [Historical promo film](docs/hackathon/archive/threadline-film.md) · [Long Tail track](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/)
