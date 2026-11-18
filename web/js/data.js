/* ======================================================================
   Fixture: case 0142 ($GRAIN) as the backend would store it. One fictional
   pump.fun token; every module payload below is what
   GET /cases/{id}/modules/{module} returns inside `data` (see mock-api.js).
   Text never embeds evidence: ids travel in `ev` arrays next to it.
   ====================================================================== */
const A = {
  mint: "7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump",
  deployer: "D3a9…7e2c", funder: "5Lf1…a9F3", hop: "8eZ1…44dQ", subject: "9cTe…4b7W",
  w2: "3a7F…91c2", w3: "E41x…Zb3d", w4: "Pz8w…1kLs", inter: "Hq7m…c2Pv",
  b7: "B7f3…5c8R", c22: "22c8…7f15", unknown: "Ua4r…Tx61", sibling: "Kp2v…9sTx"
};

/* Evidence: kind, when, what, the transaction or capture, and who reports it. */
const EVIDENCE = {
  "E-01": { kind: "tx", at: "2026-03-10 22:15", text: "Exchange hot wallet 7 -> 8eZ1…44dQ · 120.00 SOL", ref: "2pXa…kW7c" },
  "E-02": { kind: "tx", at: "2026-03-11 08:02", text: "8eZ1…44dQ -> 5Lf1…a9F3 · 119.90 SOL", ref: "5mHr…u2Qe" },
  "E-03": { kind: "tx", at: "2026-03-12 16:47", text: "5Lf1…a9F3 -> D3a9…7e2c · 24.00 SOL", ref: "3vBn…r8Ka" },
  "E-04": { kind: "tx", at: "2026-03-12 17:05", text: "pump.fun create, creator D3a9…7e2c", ref: "4kTq…9hZa" },
  "E-05": { kind: "tx", at: "2026-03-12 17:06", text: "5Lf1…a9F3 -> 9cTe…4b7W · 18.00 SOL", ref: "6sLd…p3Vn" },
  "E-06": { kind: "tx", at: "2026-03-12 17:07", text: "5Lf1…a9F3 -> 3a7F…91c2 · 16.00 SOL", ref: "2wQe…h5Mt" },
  "E-07": { kind: "tx", at: "2026-03-12 17:09", text: "5Lf1…a9F3 -> E41x…Zb3d · 22.00 SOL", ref: "7nRf…c1Yb" },
  "E-08": { kind: "tx", at: "2026-03-12 17:07 to 17:10", text: "three bonding-curve buys, 18.4% of supply", ref: "3 transactions" },
  "E-09": { kind: "tx", at: "2026-03-13 21:40", text: "migration to PumpSwap, LP burned", ref: "9cKs…e4Wu" },
  "E-10": { kind: "tx", at: "2026-03-13 21:55", text: "D3a9…7e2c sells 2.0% for 38.40 SOL", ref: "8uJp…z6Dx" },
  "E-11": { kind: "tx", at: "2026-03-13 23:12", text: "3a7F…91c2 -> Hq7m…c2Pv · 2.1% GRAIN", ref: "4hYc…m9Lr" },
  "E-12": { kind: "tx", at: "2026-03-14 09:41", text: "5Lf1…a9F3 -> 9cTe…4b7W · 12.50 SOL", ref: "7be2…d4c0" },
  "E-13": { kind: "tx", at: "2026-03-14 10:20", text: "D3a9…7e2c -> 5Lf1…a9F3 · 1.1% GRAIN", ref: "3qNw…b8Hs" },
  "E-14": { kind: "tx", at: "2026-03-22 14:03", text: "9cTe…4b7W adds GRAIN/SOL liquidity", ref: "6dPz…v2Ck" },
  "E-15": { kind: "tx", at: "2026-04-02 18:20", text: "9cTe…4b7W -> bridge deposit · 91.00 SOL", ref: "5rTb…n7Ga" },
  "E-16": { kind: "tx", at: "2026-10-18 22:03", text: "3a7F…91c2 -> Pz8w…1kLs · 1.2% GRAIN", ref: "2kVm…q4Rd" },
  "S-01": { kind: "social", at: "2026-03-12 17:12", text: "post by account 1749203381: \"fair launch. no team wallets.\"", ref: "archive capture 1 of 23" },
  "S-02": { kind: "social", at: "2026-03-13 23:30", text: "post captured by archive, deleted by 03-20: \"dev wallet locked\"", ref: "archive capture 7 of 23" }
};

const MODULES = [
  { id: "overview", name: "Token overview", answers: "What is this token and what do we know so far?", count: "3 findings" },
  { id: "holders", name: "Holder connections", answers: "Who holds the supply, and which wallets are related?", count: "1 cluster" },
  { id: "security", name: "Token security", answers: "What can the token's authorities still change?", count: "2 to review" },
  { id: "deployer", name: "Deployer research", answers: "Who created it, how were they funded, what else did they launch?", count: "4 launches" },
  { id: "funding", name: "Funding trace", answers: "Where did the money come from and where did it go?", count: "2 open ends" },
  { id: "social", name: "Social history", answers: "Which public accounts are linked, and what did they say?", count: "3 renames" },
  { id: "summary", name: "Research summary", answers: "What is established, what is suspected, what is missing?", count: "5 to check" },
  { id: "watchlists", name: "Watchlists & alerts", answers: "What changed since you last looked?", count: "4 alerts" },
  { id: "cases", name: "Saved investigations", answers: "Where are my notes, sources and snapshots?", count: "3 cases" }
];

/* The four evidence levels every module uses (PRD: Reglas de evidencia). */
const LEVELS = [
  ["fact", "a transaction proves it"],
  ["indication", "consistent pattern, an alternative remains"],
  ["hypothesis", "one missing fact would confirm it"],
  ["weak", "timing or a shared service only"]
];

const FIXTURE = {};

FIXTURE.overview = {
  sources: ["solana-rpc", "metaplex", "market-aggregator"],
  name: "Grain", symbol: "$GRAIN", chips: ["Solana", "pump.fun -> PumpSwap"],
  intro: "Market figures are live; launch facts come from the creation and migration transactions.",
  token: [
    { k: "Mint", v: A.mint, code: true },
    { k: "Network", v: "Solana mainnet · SPL Token" },
    { k: "Created", v: "2026-03-12 17:05 UTC", ev: ["E-04"] },
    { k: "Launchpad", v: "pump.fun bonding curve", note: "migrated to PumpSwap 2026-03-13 21:40", noteEv: ["E-09"] },
    { k: "Market cap", v: "$1.84M", note: "peak $3.2M on 2026-03-16" },
    { k: "Volume 24h", v: "$412K" },
    { k: "Liquidity", v: "$96.3K", note: "PumpSwap GRAIN/SOL pool" },
    { k: "Holders", v: "2,317", note: "1,108 on 2026-03-14 (case snapshot)" },
    { k: "Deployer", v: A.deployer, addr: true, note: "identified as the signing creator of the pump.fun create instruction", noteEv: ["E-04"] },
    { k: "Public links", v: "grainsol.example · x.com/graincoinsol · t.me/grainsol", note: "from the token metadata at creation" }
  ],
  findings: [
    { level: "fact", text: `One wallet, ${A.funder}, funded the deployer 18 minutes before launch and three wallets that bought 18.4% of supply in the first four minutes.`, ev: ["E-03", "E-05", "E-07"] },
    { level: "fact", text: "Mint and freeze authorities are revoked. Metadata is immutable." },
    { level: "indication", text: "The linked X account promoted two earlier launches by the same deployer under previous usernames.", ev: ["S-01"] }
  ],
  gaps: [
    { tag: "open", text: `Second source of ${A.hop}: 40 SOL from ${A.unknown}, not traced.` },
    { tag: "open", text: "Destination of 91 SOL bridged out on 04-02. Visibility ends at the bridge.", ev: ["E-15"] },
    { tag: "open", text: "Profile captures between 03-13 and 04-01 are missing." }
  ]
};

FIXTURE.holders = {
  sources: ["indexer", "solana-rpc", "service-labels"],
  holders: "2,317 holders",
  supply: [
    { cls: "pool", pct: 21.7, label: "PumpSwap pool" }, { cls: "clu", pct: 18.4, label: "cluster A (4 wallets)" },
    { cls: "oth", pct: 13.5, label: "other top holders" }, { cls: "oth faded", pct: 2.5, label: "funder + exchange" },
    { cls: "rest", pct: 43.9, label: "2,304 others" }
  ],
  nodes: {
    pool:   { x: 105, y: 110, pct: 21.7, label: "PumpSwap pool", kind: "known" },
    cex:    { x: 100, y: 285, pct: 1.4, label: "CEX deposit (labeled)", kind: "known" },
    b7:     { x: 255, y: 385, pct: 5.5, label: A.b7 },
    c22:    { x: 95, y: 405, pct: 3.1, label: A.c22 },
    d6:     { x: 255, y: 60, pct: 2.7, label: "6dQ2…a9e7" },
    a48:    { x: 375, y: 52, pct: 2.2, label: "48aa…e1Hf" },
    w3:     { x: 330, y: 225, pct: 7.4, label: A.w3, kind: "clu" },
    subj:   { x: 485, y: 150, pct: 6.2, label: A.subject + " (subject)", kind: "clu" },
    w2:     { x: 600, y: 245, pct: 3.6, label: A.w2, kind: "clu" },
    w4:     { x: 680, y: 355, pct: 1.2, label: A.w4, kind: "clu" },
    funder: { x: 470, y: 335, pct: 1.1, label: A.funder + " (funder)", kind: "fund" },
    dep:    { x: 330, y: 400, pct: 0, label: A.deployer + " (deployer, 0%)", kind: "zero" },
    inter:  { x: 670, y: 105, pct: 0, label: A.inter + " (0%)", kind: "zero" }
  },
  links: [
    { id: "f-subj", from: "funder", to: "subj", level: "fact", type: "Shared funding source", title: `${A.funder} -> ${A.subject}`, ev: ["E-05", "E-12"],
      reason: "Funded with 18.00 SOL at 17:06 on launch day, one minute before its first buy, and again with 12.50 SOL on 03-14.",
      caveat: "Funding shows a relationship between the two wallets. On its own it does not show that one person controls both." },
    { id: "f-w2", from: "funder", to: "w2", level: "fact", type: "Shared funding source", title: `${A.funder} -> ${A.w2}`, ev: ["E-06"],
      reason: "Funded with 16.00 SOL at 17:07, bought 6.9% on the bonding curve at 17:08.",
      caveat: "Same caveat: a common funder can also be a service paying out to several clients." },
    { id: "f-w3", from: "funder", to: "w3", level: "fact", type: "Shared funding source", title: `${A.funder} -> ${A.w3}`, ev: ["E-07"],
      reason: "Funded with 22.00 SOL at 17:09, bought 7.4% at 17:10. No activity before that day.",
      caveat: "Fresh wallets are common on launch day and are not evidence by themselves." },
    { id: "w2-w4", from: "w2", to: "w4", level: "fact", type: "Token transfer", title: `${A.w2} -> ${A.w4}`, ev: ["E-16"],
      reason: "Sent 1.2% of supply directly, without a swap, on 2026-10-18. The receiving wallet is new.",
      caveat: "A direct token transfer is strong evidence of a relationship, so the group now counts four wallets. It still totals 18.4%." },
    { id: "w2-inter", from: "w2", to: "inter", level: "fact", type: "Token transfer, now empty", title: `${A.w2} -> ${A.inter}`, ev: ["E-11"],
      reason: "Received 2.1% on 03-13, sold all of it on 03-15. Holds nothing today.",
      caveat: "Wallets that no longer hold the token stay on the map: they explain where part of the cluster's supply went." },
    { id: "dep-f", from: "dep", to: "funder", level: "fact", type: "Funding + token transfer", title: `${A.funder} <-> ${A.deployer}`, ev: ["E-03", "E-13"],
      reason: "The funder sent the deployer 24.00 SOL before launch; the deployer later sent 1.1% of supply back to the funder.",
      caveat: "Value moved in both directions. This is the strongest link between the deployer and cluster A in the case." },
    { id: "b7-c22", from: "b7", to: "c22", level: "weak", type: "Timing only", title: `${A.b7} · ${A.c22}`, ev: [],
      reason: "Both were funded by withdrawals from the same exchange hot wallet, two minutes apart on 03-12.",
      caveat: "Exchange withdrawals are shared by thousands of users. This is shown as a weak link and is not counted in any group." }
  ],
  groups: [
    { k: "Cluster A", v: `18.4% · ${A.subject}, ${A.w3}, ${A.w2}, ${A.w4}`, note: `linked by a shared funder (${A.funder}) and one direct token transfer` },
    { k: "Known accounts", v: "PumpSwap pool 21.7% · labeled CEX deposit 1.4%", note: "excluded from concentration figures" },
    { k: "Former holders", v: `${A.inter}, ${A.deployer}`, note: "kept on the map because supply passed through them" }
  ]
};

FIXTURE.security = {
  sources: ["solana-rpc", "demo-score-provider"],
  checks: [
    { state: "clear", name: "Mint authority", result: "Revoked", text: "No account can mint new GRAIN. pump.fun revokes it at creation.", source: "mint account · read 2026-10-19 14:22" },
    { state: "clear", name: "Freeze authority", result: "Revoked", text: "No account can freeze holder balances.", source: "mint account · read 2026-10-19 14:22" },
    { state: "clear", name: "Metadata", result: "Immutable", text: "Name, symbol, image and links can no longer be changed onchain.", source: "metadata account · isMutable = false" },
    { state: "clear", name: "Transfer fees", result: "Not applicable", text: "GRAIN uses the original SPL Token program, which has no transfer-fee or transfer-hook extensions.", source: "mint owner program" },
    { state: "detected", name: "Holder concentration", result: "34.6% in the top 10", text: "Excluding the pool and labeled accounts, the ten largest holders own 34.6%. Cluster A alone, four related wallets, holds 18.4%.", source: "holder snapshot 2026-10-19 · see Holder connections" },
    { state: "context", name: "Liquidity", result: "$96.3K, LP burned", text: "The migration burned the LP tokens, so the pool cannot be withdrawn by its creator. The pool is shallow against a $1.84M market cap: a 2% sell moves the price about 7%.", source: "migration tx", ev: ["E-09"] },
    { state: "context", name: "Provider score", result: "82 / 100 from a demo provider", text: "This provider scores authorities, LP status and top-holder share. It does not look at wallet relationships, deployer history or social accounts, which is where this case's findings are.", source: "external provider (demo) · fetched 2026-10-19 · shown with its source" },
    { state: "unverified", name: "Off-chain allocations", result: "Not verifiable", text: "The project says there is no team allocation. We cannot check agreements or wallets that never touched the token.", source: "no source available" }
  ]
};

FIXTURE.deployer = {
  sources: ["indexer", "solana-rpc"],
  address: A.deployer,
  profile: [
    { k: "First seen", v: "2026-01-04" },
    { k: "Funded by", v: `${A.funder} · 24.00 SOL, 18 min before launch`, ev: ["E-03"], note: "earlier launches were funded by the same address" },
    { k: "Transactions", v: "1,284", note: "activity volume is not a risk signal by itself" },
    { k: "GRAIN held", v: "0% today", note: "dev buy 3.1% · sold 2.0% · sent 1.1% to the funder", noteEv: ["E-10", "E-13"] }
  ],
  pattern: { level: "indication", text: "In 2 of 3 earlier launches, the deployer sold its entire allocation within 24 hours.",
    criterion: "Criterion: share of dev allocation sold within 24 h of creation, read from the deployer's swaps. It describes past behaviour and says nothing about intent." },
  launches: [
    { token: "MOSS", created: "2026-01-08", peak: "$310K", now: "$4.1K", dev: "sold 100% in 6 h", by: "@mossmarkets" },
    { token: "TALLOW", created: "2026-02-02", peak: "$88K", now: "$1.2K", dev: "sold 100% in 19 h", by: "@tallow_sol" },
    { token: "BRINE", created: "2026-02-19", peak: "$1.1M", now: "$240K", dev: "sold 60% over 3 weeks", by: "" },
    { token: "GRAIN", created: "2026-03-12", peak: "$3.2M", now: "$1.84M", dev: "sold 2.0%, sent 1.1% to funder", by: "@graincoinsol", current: true }
  ],
  attribution: `Attribution: creator field of each pump.fun create instruction signed by ${A.deployer}. The three usernames belong to one account ID, see Social history.`,
  connections: [
    { level: "fact", text: `${A.funder}: funded this address before GRAIN, MOSS and TALLOW, and received 1.1% of GRAIN back.`, ev: ["E-03", "E-13"] },
    { level: "hypothesis", text: `${A.sibling} launched two tokens in February after funding from the same source. Not yet confirmed as part of this case.` }
  ]
};

FIXTURE.funding = {
  sources: ["indexer", "service-labels"],
  groups: [
    { label: "Origin", hops: [
      { when: "03-10 22:15", from: "Exchange hot wallet 7", fromNote: "known service", to: A.hop, amount: "120.00 SOL", tags: ["transfer"], ev: ["E-01"], note: "withdrawal; the exchange's customer is not visible onchain" },
      { when: "03-11 08:02", from: A.hop, to: A.funder, amount: "119.90 SOL", tags: ["transfer"], ev: ["E-02"] },
      { when: "03-11 ??:??", from: A.unknown, to: A.hop, amount: "40.00 SOL", tags: ["end"], note: "second inflow, not traced yet" }
    ] },
    { label: "Distribution on launch day", hops: [
      { when: "03-12 16:47", from: A.funder, to: A.deployer, toNote: "deployer", amount: "24.00 SOL", tags: ["transfer"], ev: ["E-03"] },
      { when: "03-12 17:05", from: A.deployer, to: "pump.fun bonding curve", amount: "1.50 SOL", tags: ["swap"], ev: ["E-04"], note: "dev buy, 3.1% of supply" },
      { when: "03-12 17:06", from: A.funder, to: A.subject, amount: "18.00 SOL", tags: ["transfer"], ev: ["E-05"] },
      { when: "03-12 17:07", from: A.funder, to: A.w2, amount: "16.00 SOL", tags: ["transfer"], ev: ["E-06"] },
      { when: "03-12 17:09", from: A.funder, to: A.w3, amount: "22.00 SOL", tags: ["transfer"], ev: ["E-07"] }
    ] },
    { label: "After launch", hops: [
      { when: "03-13 21:55", from: A.deployer, to: "PumpSwap pool", amount: "2.0% -> 38.40 SOL", tags: ["swap"], ev: ["E-10"] },
      { when: "03-14 09:41", from: A.funder, to: A.subject, amount: "12.50 SOL", tags: ["transfer"], ev: ["E-12"] },
      { when: "03-14 10:20", from: A.deployer, to: A.funder, amount: "1.1% GRAIN", tags: ["transfer"], ev: ["E-13"] },
      { when: "03-22 14:03", from: A.subject, to: "PumpSwap GRAIN/SOL", amount: "0.8% + 20.00 SOL", tags: ["liquidity"], ev: ["E-14"] },
      { when: "04-02 18:20", from: A.subject, to: "Bridge deposit", toNote: "known service", amount: "91.00 SOL", tags: ["transfer", "end"], ev: ["E-15"], note: "destination chain and address not resolved" }
    ] }
  ]
};

/* Social history comes back partial: one archive source timed out on this read. */
FIXTURE.social = {
  sources: ["x-account", "wayback", "archive-today"],
  partial: true,
  account_id: "X account 1749203381",
  account: [
    { k: "Account ID", v: "1749203381", note: "stable across renames" },
    { k: "Current username", v: "@graincoinsol" },
    { k: "Linked by", v: "listed in GRAIN's metadata at creation; pinned post contains the mint", ev: ["E-04"] },
    { k: "Mentions of the mint", v: "14 posts" },
    { k: "Captures", v: "2 archive sources · 23 captures", note: "no captures between 03-13 and 04-01" }
  ],
  handles: [
    { date: "01-05", text: "@mossmarkets · promoted MOSS on 01-08" },
    { date: "02-01", text: "@tallow_sol · promoted TALLOW on 02-02" },
    { date: "03-11", text: "@graincoinsol · bio \"fair launch, no team wallets\" · link grainsol.example" },
    { date: "10-17", text: "bio changed to \"community token\"", chip: "new" }
  ],
  timeline: [
    { when: "03-12 17:05", onchain: `GRAIN created by ${A.deployer}`, onEv: ["E-04"] },
    { when: "03-12 17:06", onchain: `${A.funder} funds three fresh wallets; they buy 18.4% by 17:10`, onEv: ["E-08"] },
    { when: "03-12 17:12", account: "\"fair launch. no team wallets.\"", accEv: ["S-01"] },
    { when: "03-13 21:55", onchain: "deployer sells 2.0%", onEv: ["E-10"] },
    { when: "03-13 23:30", account: "\"dev wallet locked\"", gone: true, accNote: "archived capture; deleted by 03-20", accEv: ["S-02"] },
    { when: "03-14 10:20", onchain: "deployer sends 1.1% to the funder", onEv: ["E-13"] }
  ],
  gaps: [
    { tag: "partial", text: "archive-today did not answer on this read: 2 captures from that source are not in the timeline. The next refresh retries it." },
    { tag: "open", text: "No captures exist between 03-13 and 04-01, so changes in that window are unknown." }
  ],
  note: "We can only show posts and profile states that someone captured. Deleted posts without a capture cannot be recovered, and changes between captures are unknown."
};

FIXTURE.summary = {
  sources: ["derived from modules 01-06"],
  blocks: [
    { level: "fact", title: "Verified", items: [
      { text: `${A.funder} funded the deployer 18 min before launch, and three wallets that bought 18.4% within four minutes of it.`, ev: ["E-03", "E-05", "E-06", "E-07"], why: "Why it matters: a fifth of supply started in wallets with a common source." },
      { text: "The deployer sent 1.1% of supply to the funder after selling 2.0%.", ev: ["E-10", "E-13"], why: "Value moved in both directions between deployer and funder." },
      { text: "The linked account promoted MOSS and TALLOW under earlier usernames, and posted \"no team wallets\" two minutes after the cluster finished buying.", ev: ["S-01"] }
    ] },
    { level: "indication", title: "Indications", items: [
      { text: "Cluster A acted in coordination: same funder, buys within four minutes, no earlier history, and one direct transfer between members.", why: "Alternative: a payout service or OTC desk funding unrelated clients who all followed the same launch." },
      { text: "The deployer's earlier launches follow a pattern of fast, full exits (2 of 3).", why: "Alternative: GRAIN's slower sell-off may reflect a different plan for this token." }
    ] },
    { level: "hypothesis", title: "Hypotheses", items: [
      { text: "The funder and the deployer are operated by the same person or team.", why: "Would be supported by: a shared funding source upstream of 8eZ1, or the 40 SOL inflow resolving to the deployer." },
      { text: `${A.sibling} belongs to the same operator.`, why: "Would be supported by: funding from 5Lf1 or 8eZ1." }
    ] }
  ],
  gaps: [
    { tag: "trace", text: `40 SOL into ${A.hop} from ${A.unknown}.` },
    { tag: "trace", text: "Destination of the 91 SOL bridged out on 04-02." },
    { tag: "link", text: `Whether ${A.sibling} shares a funding source with the deployer.` },
    { tag: "social", text: "Profile captures for 03-13 to 04-01." },
    { tag: "off-chain", text: "Any team allocation outside the token's own wallets." }
  ],
  note: "Sniffer explains and cross-checks public data. It does not tell you whether to buy or sell, and no score here is a guarantee of safety."
};

FIXTURE.watchlists = { sources: ["watch-service"] };

FIXTURE.cases = {
  sources: ["case-store"],
  cases: [
    { id: "0142", subject: "$GRAIN", opened: "2026-03-14", last: "2026-10-19", evidence: "18 items", status: "open", current: true },
    { id: "0139", subject: "$BRINE", opened: "2026-02-24", last: "2026-03-02", evidence: "9 items · 2 notes", status: "closed" },
    { id: "0128", subject: "$MOSS", opened: "2026-01-11", last: "2026-01-15", evidence: "12 items · 4 notes", status: "archived" }
  ],
  live: { "Holders": "2,317", "Market cap": "$1.84M", "Cluster A": "4 wallets · 18.4%", "Deployer balance": "0%", "Account bio": "community token" }
};

/* Each payload's address book (contract-changes.md C01): every short form it shows, with the whole
   address, so a wallet can be copied. Fictional addresses, as the engine's case 0142 has them. */
const WALLETS = {
  "D3a9…7e2c": "D3a9wPkQK9cb7ryHk3ZgUFDPsTqwhdfv9LmpfWEB7e2c",
  "5Lf1…a9F3": "5Lf1zPi9HEy3ydBbc436WtnAFgHdLARCiUnBcTvJa9F3",
  "8eZ1…44dQ": "8eZ1r96VHa2GNDF8MbzpCvJboJdzwdo2w4vfMcpg44dQ",
  "Ua4r…Tx61": "Ua4rtiQ62ZErQfyveeRd6KQmx7t9K4i2ccwyZ41Tx61",
  "B7f3…5c8R": "B7f31Qn5XcdKHmShwA2dAjMGzFSAtjxiLpVpNxJT5c8R",
  "22c8…7f15": "22c8U462Wy8W63nD8Jk2snu5YoxySwfsHxQimDsb7f15",
  "6dQ2…a9e7": "6dQ2mnbAq7Fsq9Ub3MwbJSEzYqaqRtqP2mXUqwaia9e7",
  "48aa…e1Hf": "48aaor2yEaFoXhHeGJs9hBgaEcSv8Rn6ufDekJEVe1Hf",
  "E41x…Zb3d": "E41xuFeu8wkoXTQEZMqxQqrgbwxd4ArVhwTdXqcGZb3d",
  "9cTe…4b7W": "9cTe4Top8vDHtcorBuEUktUTy69mxSjV9JoBPr4E4b7W",
  "3a7F…91c2": "3a7FKYa3xgmdgQWwwfLEErELL5bFYDyjnKNACBZ291c2",
  "Pz8w…1kLs": "Pz8wdS9Xbr5U9wPYQ6DSfvRwxCsZoBZMsvCmTC51kLs",
  "Hq7m…c2Pv": "Hq7mwX7NQhBX6Uikr4odVsBqFwYg6D14SabGGZFLc2Pv",
  "Kp2v…9sTx": "Kp2vhYi9UWQdorwT2DGB5rgBPzZ1HqyLNwYFbHy9sTx"
};
const addressBook = (...shorts) => Object.fromEntries(shorts.map(s => [s, WALLETS[s]]));
FIXTURE.overview.addresses = addressBook("D3a9…7e2c", "5Lf1…a9F3", "8eZ1…44dQ", "Ua4r…Tx61");
FIXTURE.holders.addresses = addressBook("B7f3…5c8R", "22c8…7f15", "6dQ2…a9e7", "48aa…e1Hf", "E41x…Zb3d", "9cTe…4b7W", "3a7F…91c2", "Pz8w…1kLs", "5Lf1…a9F3", "D3a9…7e2c", "Hq7m…c2Pv");
FIXTURE.deployer.addresses = addressBook("D3a9…7e2c", "5Lf1…a9F3", "Kp2v…9sTx");
FIXTURE.funding.addresses = addressBook("8eZ1…44dQ", "5Lf1…a9F3", "Ua4r…Tx61", "D3a9…7e2c", "9cTe…4b7W", "3a7F…91c2", "E41x…Zb3d");
FIXTURE.social.addresses = addressBook("D3a9…7e2c", "5Lf1…a9F3");
FIXTURE.summary.addresses = addressBook("5Lf1…a9F3", "8eZ1…44dQ", "Kp2v…9sTx", "Ua4r…Tx61");

/* Seed state the mock API serves through its own endpoints (notes, snapshots, watches, alerts). */
const SEED = {
  notes: [
    { at: "2026-03-14 09:50", text: "Funder pays the subject again, 12.50 SOL. Saved as evidence.", ev: ["E-12"] },
    { at: "2026-03-20 11:05", text: "\"dev wallet locked\" post is gone. Archive capture attached.", ev: ["S-02"] },
    { at: "2026-10-18 22:40", text: "Cluster grows to four wallets after a direct transfer.", ev: ["E-16"] }
  ],
  snapshots: [
    { id: "snap-1", at: "2026-03-14 10:30", by: "case opened",
      values: { "Holders": "1,108", "Market cap": "$640K", "Cluster A": "3 wallets · 18.4%", "Deployer balance": "1.1%", "Account bio": "fair launch, no team wallets" } }
  ],
  watches: [
    { id: "w1", kind: "token", target: "$GRAIN", rule: "cluster A changes by more than 0.5% · authority or metadata changes · new pool" },
    { id: "w2", kind: "wallet", target: A.deployer, rule: "creates a token · sends more than 5 SOL" },
    { id: "w3", kind: "wallet", target: A.funder, rule: "funds a wallet that has never been active" },
    { id: "w4", kind: "account", target: "@graincoinsol", rule: "username, name, bio or link changes · new archive capture" }
  ],
  alerts: [
    { id: "a4", at: "10-19 08:14", text: `${A.deployer} funded a new wallet, Rt5k…2mNa, with 4.50 SOL. No token created yet.`, seen: false },
    { id: "a3", at: "10-18 22:03", text: `Cluster A: ${A.w2} sent 1.2% to new wallet ${A.w4}. Group total unchanged at 18.4%.`, ev: ["E-16"], seen: false },
    { id: "a2", at: "10-17 15:40", text: "@graincoinsol changed its bio from \"fair launch, no team wallets\" to \"community token\".", seen: true },
    { id: "a1", at: "10-16 11:02", text: "New archive capture added to case 0142.", seen: true }
  ]
};

/* Rules a new watch can use, by target kind (POST /watches validates against these). */
const WATCH_RULES = {
  token: ["cluster changes by more than 0.5%", "authority or metadata changes", "a new pool appears"],
  wallet: ["creates a token", "sends more than 5 SOL", "funds a never-active wallet"],
  account: ["username or bio changes", "posts about the mint", "new archive capture"]
};
