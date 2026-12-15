# Sniffer · Long Tail submission copy

**Track** · Analytics, Data & Media  
**Submission deadline** · 15 December 2026 at 23:59 UTC (20:59 in Argentina)  
**Live product** · <https://sniffer.mmrzz.com>  
**Real case for judges** · <https://sniffer.mmrzz.com/?case=ifcred9501am#deployer>

The listing's public form definition contains six required fields and one optional feedback field. It specifies a video of up to three minutes and does not publish text character limits. Check the signed-in form for any additional validation. Every figure below was read from the public case on 15 Dec 2026, from its build of 13 Dec at 23:33 UTC, or from the dated study record. [Official track and form](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/) · [Release gate](../backend/hackathon-release.md)

One line runs through every piece: **The token is new. The creator isn't.**

## Copy into the official fields

### 1 · Public GitHub repository

```text
https://github.com/MzzuMrz/sniffer
```

The judge README has to be on the default branch before this link goes into the form.

### 2 · Video

```text
https://youtu.be/RlVUHc8sytE
```

Uploaded to YouTube on 15 Dec 2026 and checked without signing in.

Upload `output/long-tail/sniffer-live-film.mp4` to YouTube, Loom or X with `sniffer-live-film.en.vtt` as English captions. Paste the link after confirming playback in a signed-out window. The film runs 2:52. `sniffer-live-film-no-voice.mp4` is the same cut without narration. [Video script and capture notes](film-script.md)

### 3 · Project name and one-line pitch

```text
Sniffer: the token is new, the creator isn't. See what happened to a Solana creator's earlier launches, with CoinGecko market history and a transaction behind every claim.
```

Two alternatives in other registers.

```text
Sniffer turns a Solana token launch into a verifiable research case by pairing the creator's transactions with CoinGecko market history.
```

```text
Sniffer answers one question about any Solana launch: what happened to this creator's previous launches, and how can I verify it?
```

### 4 · CoinGecko API role

```text
CoinGecko tells a researcher what the market did after each launch, which Solana alone cannot. In our public case, two earlier launches by the same creator address look alike onchain, with allocation-sized sales 15 and 17 seconds after launch. CoinGecko's pool history separates them: one had its last active day 41 days after launch and an estimated peak of $2.07M, the other 9 days and $39K. Sniffer resolves pump.fun curves and PumpSwap pools in batches, then merges daily USD OHLCV into an estimated peak, qualifying activity days and a 30-day chart for each launch. It also counts how many of a creator's launches still traded after 7 and 30 days, 10 of 14 and 4 of 11 in this case. The companion study aligns hourly candles to launch time and uses Megafilter for young-pool cohorts outside pump.fun. Every chart carries its read date, a GeckoTerminal pool link and CoinGecko attribution.
```

### 5 · Solana integration

```text
Solana tells a researcher who launched a token and what they did, in a form anyone can open. Sniffer reads mainnet through Helius. It resolves the mint, supply and authorities, attributes each launch to the address that signed the pump.fun create instruction, and parses that address's buys, sales and transfers. In our public case this ties 15 earlier launches to one creator address and shows it selling its entire allocation within 24 hours in 8 of them. Each finding carries an evidence ID that opens the transaction. E-63 records 8.03574656 SOL reaching the creator 16 minutes before launch, with its signature on Solscan. The pump.fun study counts create instructions onchain, so launches with zero trades stay in the denominator. Public cases open without a wallet, and starting a new live case uses wallet sign-in.
```

### 6 · Team members' X handles

```text
@Sniffer_CO
```

The project's account, as the team's handle.

### 7 · Optional developer feedback

```text
Pool-address lookups let us join Solana-derived bonding curves and PumpSwap pools straight to CoinGecko data, which made a per-creator market history practical. One finding may be useful to you. For one pump.fun hour we counted 1,122 create instructions onchain and found 1,063 of them in the matching Megafilter lookup on 3 Dec, or 94.7%. The 30 missing launches we checked by hand had zero reserves and zero trades. Megafilter also returned no pools for a Meteora DBC hour queried 14 days back, while a comparable hour fetched two days later listed 107. A documented statement of how far back discovery reaches, and a flag when a candle history is truncated, would let builders state their denominators with confidence.
```

## Longer copy for the video description or an additional project field

### Short project description

```text
Sniffer is a read-only research workspace for Solana launches. A case brings together the creator's transaction history, the markets of their earlier launches and the source behind each finding. For Long Tail we added a CoinGecko market track record for every creator, and a launch survival study that counts pump.fun launches on Solana and follows sampled markets with CoinGecko data. A reader can trace an aggregate back to a token and a claim back to a transaction. Coverage gaps stay visible.
```

### Methodology and impact

```text
Creator attribution comes from Solana instructions, while pool price and volume come from CoinGecko. Cases disclose their read dates and which histories were available. The study uses a deterministic mint sample, launch-aligned hourly candles and uncertainty intervals. The included four-hour trial demonstrates the method and the public records that support it. For research writers and reviewers, this makes it possible to verify a claim or reuse a citation without reconstructing the case across several tools.
```

### Video title

```text
The token is new. The creator isn't. | Sniffer · Long Tail
```

Two alternatives.

```text
Sniffer | What happened to this creator's previous launches?
```

```text
Sniffer | Long Tail | Evidence-backed Solana launch research
```

### Video description

```text
A real, signed-out Sniffer case, captured on 15 December 2026. One creator address, 15 earlier launches. Solana shows the creator's sales: in eight launches, allocation-sized sales within 10 to 56 seconds. CoinGecko shows what each market did next. We follow evidence E-63 to Solscan, export the case as a 92-page PDF with 386 cited records, and close on a separate, dated study trial.

Open the case: https://sniffer.mmrzz.com/?case=ifcred9501am#deployer
Code and README: https://github.com/MzzuMrz/sniffer
Recorded study: https://sniffer.mmrzz.com/#proof

Built during Long Tail: the creator market track record and the launch survival study.
Data by Coingecko API. On-chain market data provided by GeckoTerminal. Solana reads through Helius.
Original music and sound, synthesised for this film. English captions available.
```

## Sharing

### Post for X

```text
The token is new. The creator isn't.

One Solana creator address, 15 earlier launches. In 8, it sold its whole allocation within 24h. Two look identical onchain. @coingecko_api pool history tells them apart.

Open the case, check our work:
https://sniffer.mmrzz.com/?case=ifcred9501am#deployer

@superteam
```

### Teaser

`output/long-tail/sniffer-teaser.mp4` runs 30 seconds with no voice, in the film's own language: the cat and its bait under **every token looks new / some creators aren't**, the real case printed as a tree, one fact and one indication, then **no verdicts, no buy signals** and the logotype with the case URL.
