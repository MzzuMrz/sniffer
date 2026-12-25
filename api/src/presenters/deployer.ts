import { creatorActivity, creatorSolLedger } from "../engine/creator-activity.js";
import { Context } from "../engine/context.js";
import { count, minutesBetween, screenDate, sellDuration, share, short, sol, sourceName, usd, wholePercent } from "../format/index.js";
import { ENGINE_CONFIG } from "../engine/config.js";
import { activeDays, bestPeak, historyProviders, launchOutcomes, withHistory } from "../engine/launch-outcomes.js";
import { LIVE_DEFAULTS } from "../live/config.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";
import type { LaunchFact } from "../domain/facts.js";
import { isMarketHistorySource, poolPage } from "../domain/market-history-sources.js";
import type { LaunchChart } from "../contract/modules/deployer.js";

/** 04 Deployer research: profile, pattern, launches, attribution and connections. */
const T = {
  funded: template(
    "present.deployer.funded",
    (p: { funder: string; amount: string; minutes: number }) => `${p.funder} · ${p.amount}, ${p.minutes} min before launch`,
    [{ funder: "5Lf1…a9F3", amount: "24.00 SOL", minutes: 18 }],
  ),
  fundedNote: template("present.deployer.funded_note", () => "earlier launches were funded by the same address", [{}]),
  firstFunded: template(
    "present.deployer.first_funded",
    (p: { funder: string; amount: string; day: string }) => `${p.funder} · ${p.amount} on ${p.day}`,
    [{ funder: "5tzF…uAi9", amount: "1.50 SOL", day: "2025-01-04" }],
  ),
  firstFundedNote: template(
    "present.deployer.first_funded_note",
    () => "the first SOL this address received, and only its immediate sender; where that SOL came from is in the Funding trace",
    [{}],
  ),
  firstNotRead: template("present.deployer.first_not_read", () => "not read", [{}]),
  firstNotReadNote: template(
    "present.deployer.first_not_read_note",
    () => "the first transactions of this address were not read back to its first one",
    [{}],
  ),
  attributionLive: template(
    "present.deployer.attribution_live",
    (p: { deployer: string }) =>
      `Attribution: each launch is a pump.fun create instruction that ${p.deployer} signed as its user (the account that creates and pays), read with Helius Parsed Events. Launches through other launchpads are not read.`,
    [{ deployer: "VgRH…5SGq" }],
  ),
  devNone: template("present.deployer.dev_none", () => "no dev buy at creation", [{}]),
  activeStill: template("present.deployer.active_still", () => "still trading", [{}]),
  activeNone: template("present.deployer.active_none", () => "no day of real trading", [{}]),
  activeLaunchDay: template("present.deployer.active_launch_day", () => "last active on launch day", [{}]),
  activeUntil: template(
    "present.deployer.active_until",
    (p: { day: string; after: number }) => `last active ${p.day} · ${p.after} day${p.after === 1 ? "" : "s"} after launch`,
    [{ day: "2026-03-04", after: 3 }, { day: "2026-03-02", after: 1 }],
  ),
  bestPeakLabel: template("present.deployer.best_peak_label", () => "Earlier launches' best peak", [{}]),
  bestPeakNote: template(
    "present.deployer.best_peak_note",
    (p: { symbol: string; day: string; provider: string }) => `${p.symbol} on ${p.day} · daily high times today's supply · data provided by ${p.provider}`,
    [{ symbol: "MOSS", day: "2026-03-02", provider: "CoinGecko" }],
  ),
  tradingLabel: template("present.deployer.trading_label", (p: { days: number }) => `Still trading after ${p.days} days`, [{ days: 7 }]),
  tradingValue: template(
    "present.deployer.trading_value",
    (p: { still: number; total: number }) => `${p.still} of ${p.total} earlier launch${p.total === 1 ? "" : "es"}`,
    [{ still: 3, total: 12 }, { still: 0, total: 1 }],
  ),
  tradingNote: template(
    "present.deployer.trading_note",
    (p: { pct: number; providers: string }) => `at least one observed day at or after the threshold with volume >= ${p.pct}% of the busiest observed day; this does not prove uninterrupted trading · data provided by ${p.providers}`,
    [{ pct: 1, providers: "CoinGecko" }],
  ),
  txNote: template("present.deployer.tx_note", () => "activity volume is not a risk signal by itself", [{}]),
  held: template("present.deployer.held", (p: { pct: string }) => `${p.pct} today`, [{ pct: "0%" }]),
  heldNote: template(
    "present.deployer.held_note",
    (p: { bought: string; sold?: string; sent?: string; to?: string }) =>
      [`dev buy ${p.bought}`, ...(p.sold === undefined ? [] : [`sold ${p.sold}`]), ...(p.sent === undefined ? [] : [`sent ${p.sent} to ${p.to ?? ""}`])].join(" · "),
    [{ bought: "3.1%", sold: "2.0%", sent: "1.1%", to: "the funder" }],
  ),
  criterion: template(
    "present.deployer.criterion",
    (p: { hours: number }) =>
      `Criterion: share of dev allocation sold within ${p.hours} h of creation, read from the deployer's swaps. It describes past behaviour and says nothing about intent.`,
    [{ hours: 24 }],
  ),
  noPattern: template(
    "present.deployer.no_pattern",
    (p: { launches: number; min: number }) =>
      `${p.launches} earlier launch${p.launches === 1 ? "" : "es"}; no pattern is described below ${p.min}.`,
    [{ launches: 1, min: 3 }],
  ),
  noPatternExits: template("present.deployer.no_exits", (p: { launches: number }) => `In none of ${p.launches} earlier launches did the deployer sell its entire allocation within a day.`, [{ launches: 3 }]),
  devSold: template("present.deployer.dev_sold", (p: { pct: string; how: string }) => `sold ${p.pct} of allocation size in observed swaps · ${p.how}`, [{ pct: "100%", how: "first sale after 6 h" }]),
  devCurrent: template(
    "present.deployer.dev_current",
    (p: { sold: string; sent?: string; to?: string }) => `direct sales observed: ${p.sold}${p.sent === undefined ? "" : `, transferred ${p.sent} to ${p.to ?? "recipient addresses"}`}`,
    [{ sold: "2.0%", sent: "1.1%" }],
  ),
  devHeld: template("present.deployer.dev_held", () => "no sales observed", [{}]),
  attribution: template(
    "present.deployer.attribution",
    (p: { launchpad: string; deployer: string; usernames?: string }) =>
      `Attribution: creator field of each ${p.launchpad} create instruction signed by ${p.deployer}.${p.usernames === undefined ? "" : ` The ${p.usernames} usernames belong to one account ID, see Social history.`}`,
    [{ launchpad: "pump.fun", deployer: "D3a9…7e2c", usernames: "three" }, { launchpad: "pump.fun", deployer: "VgRH…5SGq" }],
  ),
};
const WORDS = ["zero", "one", "two", "three", "four", "five", "six"];

export function presentDeployer(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { facts, analysis } = p;
  const deployer = facts.token.creator;
  const wallet = facts.wallets.find(w => w.address === deployer);
  const createdAt = facts.token.created_at;
  const funding = facts.transactions
    .filter(tx => tx.kind === "transfer" && tx.at <= createdAt)
    .flatMap(tx => tx.moves.filter(m => m.to === deployer && m.asset === "SOL" && BigInt(m.raw) >= BigInt(ENGINE_CONFIG.minFundingLamports.value)).map(m => ({ m, tx })))
    .at(-1);
  const repeat = p.findings("finding.deployer_funder").find(f => f.module === "deployer");
  const aliasOf = (signature: string) => analysis.evidence.find(e => e.kind === "tx" && e.signatures.length === 1 && e.signatures[0] === signature)?.alias;

  /* Whether this funder also funded the deployer before one of its earlier launches. */
  const fundedEarlier = (funder: string) =>
    facts.launches.some(
      l =>
        l.creator === deployer &&
        l.created_at < createdAt &&
        facts.transactions.some(tx => tx.kind === "transfer" && tx.at <= l.created_at && tx.moves.some(m => m.from === funder && m.to === deployer && m.asset === "SOL")),
    );
  const profile: Record<string, unknown>[] = [];
  if (wallet?.first_seen_at !== undefined) profile.push({ k: "First seen", v: screenDate(wallet.first_seen_at) });
  /* Live: "Funded by" is the first SOL the address received (its immediate sender only, as Helius' funded-by). */
  const live = facts.history_reads !== undefined;
  const first = facts.transactions
    .filter(tx => tx.kind === "transfer")
    .flatMap(tx => tx.moves.filter(m => m.to === deployer && m.asset === "SOL").map(m => ({ m, tx })))
    .at(0);
  const fromStart = (facts.history_reads ?? []).some(h => h.wallet === deployer && h.from === null);
  if (live) {
    const alias = first === undefined ? undefined : aliasOf(first.tx.signature);
    profile.push(
      fromStart && first !== undefined
        ? {
            k: "Funded by",
            v: T.firstFunded({ funder: short(first.m.from), amount: sol(first.m.raw), day: screenDate(first.tx.at) }),
            ...p.evField(alias === undefined ? [] : [alias]),
            note: T.firstFundedNote({}),
          }
        : { k: "Funded by", v: T.firstNotRead({}), note: T.firstNotReadNote({}) },
    );
  }
  if (funding !== undefined && (!live || funding.tx.signature !== first?.tx.signature)) {
    const alias = aliasOf(funding.tx.signature);
    profile.push({
      k: live ? "Funded before launch" : "Funded by",
      v: T.funded({ funder: live ? short(funding.m.from) : p.display(funding.m.from), amount: sol(funding.m.raw), minutes: minutesBetween(funding.tx.at, createdAt) }),
      ...p.evField(alias === undefined ? [] : [alias]),
      ...(repeat !== undefined && fundedEarlier(funding.m.from) ? { note: T.fundedNote({}) } : {}),
    });
  }
  if (wallet?.tx_count !== undefined) profile.push({ k: "Transactions", v: count(wallet.tx_count.value), note: T.txNote({}) });

  const create = facts.transactions.find(tx => tx.signature === facts.token.create_signature);
  const bought = create?.moves.find(m => m.to === deployer && m.asset === facts.token.mint)?.raw;
  const sells = facts.transactions.filter(tx => tx.kind === "swap" && tx.moves.some(m => m.from === deployer && m.asset === facts.token.mint));
  const sends = facts.transactions.filter(tx => tx.kind === "transfer" && tx.moves.some(m => m.from === deployer && m.asset === facts.token.mint));
  const soldRaw = sells.flatMap(tx => tx.moves.filter(m => m.from === deployer && m.asset === facts.token.mint)).reduce((s, m) => s + BigInt(m.raw), 0n);
  const sent = sends.flatMap(tx => tx.moves.filter(m => m.from === deployer && m.asset === facts.token.mint));
  const sentRaw = sent.reduce((s, m) => s + BigInt(m.raw), 0n);
  if (bought !== undefined) {
    profile.push({
      k: `${facts.token.symbol} held`,
      v: T.held({ pct: p.pctText(deployer) }),
      note: T.heldNote({
        bought: live && create?.initial_supply_raw !== undefined ? `${share(bought, BigInt(create.initial_supply_raw))} of initial supply` : share(bought, p.supply),
        ...(soldRaw > 0n ? { sold: share(soldRaw, p.supply) } : {}),
        ...(sentRaw > 0n ? { sent: share(sentRaw, p.supply), to: new Set(sent.map(m => m.to)).size > 1 ? `${new Set(sent.map(m => m.to)).size} addresses (amounts below)` : sent[0]?.to === funding?.m.from ? "the funder" : short(sent[0]?.to ?? "") } : {}),
      }),
      ...p.evField([...sells, ...sends].map(tx => aliasOf(tx.signature)).filter((a): a is string => a !== undefined), "noteEv"),
    });
  }

  const recipients = new Map<string, bigint>();
  for (const m of sent) recipients.set(m.to, (recipients.get(m.to) ?? 0n) + BigInt(m.raw));
  if (live) for (const [address, raw] of recipients) profile.push({ k: `Transferred to ${short(address)}`, v: `${share(raw, p.supply)} of current supply`, note: facts.wallets.find(w => w.address === address)?.custody?.detail ?? p.labelOf(address) ?? "Controller not established by this transfer." });

  const earlier = facts.launches.filter(l => l.creator === deployer && l.created_at < createdAt);
  /* What happened to their markets (ADR 0037): only from launches whose market history was read. */
  const best = bestPeak(withHistory(earlier));
  if (best !== undefined) {
    profile.push({ k: T.bestPeakLabel({}), v: usd(best.peak_market_cap_usd.value), note: T.bestPeakNote({ symbol: best.symbol, day: screenDate(best.peak_market_cap_usd.at), provider: sourceName(best.peak_market_cap_usd.source) }) });
  }
  const outcomes = launchOutcomes(earlier, ENGINE_CONFIG.launchFadeDays.value);
  if (outcomes.told.length > 0) {
    profile.push({
      k: T.tradingLabel({ days: ENGINE_CONFIG.launchFadeDays.value }),
      v: T.tradingValue({ still: outcomes.told.length - outcomes.faded.length, total: outcomes.told.length }),
      note: T.tradingNote({ pct: LIVE_DEFAULTS.launchActiveVolumePct, providers: historyProviders(earlier) }),
    });
  }
  const lasting = launchOutcomes(earlier, ENGINE_CONFIG.launchLongDays.value);
  if (lasting.told.length > 0) {
    profile.push({
      k: T.tradingLabel({ days: ENGINE_CONFIG.launchLongDays.value }),
      v: T.tradingValue({ still: lasting.told.length - lasting.faded.length, total: lasting.told.length }),
      note: T.tradingNote({ pct: LIVE_DEFAULTS.launchActiveVolumePct, providers: historyProviders(earlier) }),
    });
  }
  const patternFinding = p.findings("finding.deployer_pattern")[0];
  const pattern =
    patternFinding !== undefined
      ? { level: patternFinding.level, text: patternFinding.module_text ?? patternFinding.text, criterion: T.criterion({ hours: ENGINE_CONFIG.patternExitHours.value }) }
      : earlier.length < ENGINE_CONFIG.patternMinLaunches.value
        ? { level: "fact", text: T.noPattern({ launches: earlier.length, min: ENGINE_CONFIG.patternMinLaunches.value }), criterion: T.criterion({ hours: ENGINE_CONFIG.patternExitHours.value }) }
        : { level: "fact", text: T.noPatternExits({ launches: earlier.length }), criterion: T.criterion({ hours: ENGINE_CONFIG.patternExitHours.value }) };

  const promoted = new Map((analysis.social?.states ?? []).filter(s => s.promoted !== undefined).map(s => [s.promoted?.symbol ?? "", s.username]));
  const launches: Record<string, unknown>[] = earlier.map(l => {
    const active = activeDays(l);
    return {
      token: l.symbol,
      created: screenDate(l.created_at),
      peak: l.peak_market_cap_usd === null ? "not read" : usd(l.peak_market_cap_usd.value),
      now: l.market_cap_usd === null ? "not read" : usd(l.market_cap_usd.value),
      ...(active === undefined
        ? {}
        : {
            active:
              active.kind === "still"
                ? T.activeStill({})
                : active.kind === "none"
                  ? T.activeNone({})
                  : active.after === 0
                    ? T.activeLaunchDay({})
                    : T.activeUntil({ day: active.day, after: active.after }),
          }),
      ...chartOf(l),
      dev: launchSales(l),
      by: promoted.has(l.symbol) ? `@${promoted.get(l.symbol) ?? ""}` : "",
    };
  });
  const peak = p.market("peak_market_cap_usd");
  const current = p.market("market_cap_usd");
  const marketActivity = p.market("market_active_days");
  launches.push({
    token: facts.token.symbol,
    created: screenDate(createdAt),
    peak: peak === undefined ? "not read" : usd(peak.value),
    now: current === undefined ? "not read" : usd(current.value),
    ...(marketActivity === undefined ? {} : { active: marketActivity.at === undefined ? T.activeNone({}) : `last active ${screenDate(marketActivity.at)}` }),
    dev: T.devCurrent({ sold: share(soldRaw, p.supply), ...(sentRaw > 0n ? { sent: share(sentRaw, p.supply) } : {}) }),
    by: analysis.social?.current_username === null || analysis.social === null ? "" : `@${analysis.social.current_username}`,
    current: true,
  });

  const usernames = new Set((analysis.social?.states ?? []).map(s => s.username)).size;
  const connections = analysis.findings
    .filter(f => f.rule === "finding.deployer_funder" || f.rule === "finding.sibling_launcher")
    .filter(f => f.module === "deployer")
    .map(f => ({ level: f.level, text: f.module_text ?? f.text, ...p.evField(f.evidence) }));

  return {
    payload: {
      address: short(deployer),
      ...(live ? { activity: creatorActivity(new Context(facts)), sol_ledger: creatorSolLedger(new Context(facts)) } : {}),
      profile,
      pattern,
      launches,
      attribution: live
        ? T.attributionLive({ deployer: short(deployer) })
        : T.attribution({ launchpad: p.facts.token.launchpad ?? "pump.fun", deployer: short(deployer), ...(usernames > 1 ? { usernames: WORDS[usernames] ?? String(usernames) } : {}) }),
      connections,
    },
    sources: p.sources([
      ...facts.transactions.map(t => t.source),
      ...facts.holdings.map(h => h.source),
      /* The market histories it shows (ADR 0037), so their attribution sits under the module. Other market figures were never listed here. */
      ...earlier.flatMap(l => (l.activity === null || l.activity === undefined ? [] : [l.activity.source])),
      ...(peak !== undefined && isMarketHistorySource(peak.source) ? [peak.source] : []),
    ]),
  };
}

export function launchSales(launch: Pick<LaunchFact, "created_at" | "dev_bought_raw" | "dev_sells">): string {
  const allocation = BigInt(launch.dev_bought_raw);
  if (allocation === 0n) return T.devNone({});
  const sales = [...launch.dev_sells].filter(s => BigInt(s.raw) > 0n).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const first = sales[0], last = sales.at(-1);
  if (first === undefined || last === undefined) return T.devHeld({});
  let total = 0n;
  let completedAt: string | undefined;
  for (const sale of sales) {
    total += BigInt(sale.raw);
    if (total >= allocation && completedAt === undefined) completedAt = sale.at;
  }
  const timing = (label: string, from: string, to: string) => `${label}: ${sellDuration(from, to)}`;
  const elapsed = [
    timing("launch to first sale", launch.created_at, first.at),
    sales.length === 1 ? "one observed sale" : timing("first to last observed sale", first.at, last.at),
    ...(completedAt === undefined ? [] : [timing("launch to allocation-sized sales", launch.created_at, completedAt)]),
  ];
  const pctSold = Number((total * 100n) / allocation);
  return T.devSold({ pct: pctSold === 0 ? "<1%" : wholePercent(Math.min(100, pctSold)), how: elapsed.join(" · ") });
}

const DAY_MS = 86_400_000;
/** Whole days from the creation day to `at`'s day (UTC days, as the daily candles are). */
const daysAfter = (createdAt: string, at: string): number => Math.max(0, Math.round((Date.parse(at.slice(0, 10)) - Date.parse(createdAt.slice(0, 10))) / DAY_MS));

/** The launch's first 30 days as a mini-chart (C35), when its market history came with its shape. */
function chartOf(l: LaunchFact): { chart: LaunchChart } | Record<string, never> {
  const activity = l.activity;
  if (activity === null || activity === undefined || activity.path === undefined) return {};
  return {
    chart: {
      window_days: 30,
      points: activity.path,
      peak_day: l.peak_market_cap_usd === null ? null : daysAfter(l.created_at, l.peak_market_cap_usd.at),
      last_active_day: activity.last_active_at === null ? null : daysAfter(l.created_at, activity.last_active_at),
      pool_url: poolPage(activity.source, activity.pool),
      read_at: activity.read_at,
    },
  };
}
