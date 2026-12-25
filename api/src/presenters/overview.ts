import { isMarketHistorySource, poolPage } from "../domain/market-history-sources.js";
import type { Finding, Gap } from "../domain/analysis.js";
import { screenDate, screenDateTime, short, sourceName, usd } from "../format/index.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/** 01 Token overview: the token, its market, the headline findings and the gaps that matter most. */
const perSource = template("present.overview.per_source", (p: { source: string }) => `count per ${p.source}`, [{ source: "Jupiter" }]);
const intro = template(
  "present.overview.intro",
  () => "Market figures are live; launch facts come from the creation and migration transactions.",
  [{}],
);
const migrated = template(
  "present.overview.migrated",
  (p: { when: string }) => `migrated to PumpSwap ${p.when}`,
  [{ when: "2026-03-13 21:40" }],
);
const peak = template("present.overview.peak", (p: { value: string; day: string }) => `peak ${p.value} on ${p.day}`, [{ value: "$3.2M", day: "2026-03-16" }]);
/* A peak from a market history names its provider next to the number (ADR 0037, 0045). */
const peakFromHistory = template("present.overview.peak_history", (p: { value: string; day: string; provider: string }) => `observed peak estimate ${p.value} on ${p.day}: daily high × current mint supply, not historical circulating market cap · data provided by ${p.provider}`, [{ value: "$3.2M", day: "2026-03-16", provider: "CoinGecko" }]);
const snapshot = template(
  "present.overview.snapshot",
  (p: { value: string; day: string }) => `${p.value} on ${p.day} (case snapshot)`,
  [{ value: "1,108", day: "2026-03-14" }],
);
const deployerNote = template(
  "present.overview.deployer",
  () => "identified as the signing creator of the pump.fun create instruction",
  [{}],
);
/* A token not launched on pump.fun (ADR 0036): its deployer and its launchpad come from the mint's creation. */
const payerNote = template(
  "present.overview.deployer_payer",
  () => "the wallet that signed and paid for the mint's creation; a launchpad that pays for its users' creations shows up here instead of them",
  [{}],
);
const launchpadNote = template(
  "present.overview.launchpad_program",
  (p: { launchpad: string }) => `the ${p.launchpad} program ran in the mint's creation transaction`,
  [{ launchpad: "MetaDAO" }],
);
const noLaunchpad = template("present.overview.launchpad_none", () => "none identified", [{}]);
const noLaunchpadNote = template(
  "present.overview.launchpad_none_note",
  () => "no launchpad program Sniffer knows ran in the mint's creation transaction",
  [{}],
);
const linksNote = template("present.overview.links", () => "from the token metadata at creation", [{}]);
const poolNote = template("present.overview.pool", (p: { pair: string }) => `PumpSwap ${p.pair} pool`, [{ pair: "GRAIN/SOL" }]);

/** Gaps the overview shows first: money that is not traced, money that left visibility, missing captures. */
const PRIORITY: Record<string, number> = { coverage: 0, non_sol_asset: 1, depth: 2, not_read: 3, no_inflow: 4, service_bridge: 5 };

/** The three headline findings, in their order. */
export function overviewFindings(p: Presenting): Finding[] {
  return p.analysis.findings
    .filter(f => f.headline !== undefined)
    .sort((a, b) => (a.headline ?? 0) - (b.headline ?? 0))
    .slice(0, 3);
}

/**
 * The gaps the overview shows: first what the overview itself could not read (a source down, a
 * source with nothing), then the three that matter most elsewhere: where the money trace stops, then
 * missing captures.
 */
export function overviewGaps(p: Presenting): Gap[] {
  const own = p.gaps(g => g.module === "overview" && (g.kind === "source_unavailable" || g.kind === "unverifiable"));
  const elsewhere = p
    .gaps(g => (g.kind === "trace_end" && g.reason !== undefined && g.reason in PRIORITY) || g.kind === "capture_missing")
    .sort((a, b) => rank(a) - rank(b))
    .slice(0, 3);
  return [...own, ...elsewhere];
}

export function presentOverview(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const { token } = p.facts;
  const ev = (signature: string | null) => {
    const found = p.analysis.evidence.find(e => e.kind === "tx" && signature !== null && e.signatures.includes(signature) && e.signatures.length === 1);
    return found === undefined ? [] : [found.alias];
  };
  const marketCap = p.market("market_cap_usd");
  const marketActivity = p.market("market_active_days");
  const holderDisplay = p.facts.history_reads === undefined ? undefined : p.holderDisplay();
  const top = p.market("peak_market_cap_usd");
  const volume = p.market("volume_24h_usd");
  const liquidity = p.market("liquidity_usd");
  const opened = p.facts.snapshots.find(s => s.taken_by === "system");
  const links = [token.links.website, token.links.x, token.links.telegram].filter((l): l is string => l !== undefined);
  const program = token.token_program === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA" ? "SPL Token" : "Token-2022";
  /* A pump.fun coin has its bonding curve; any other token is read from its mint's creation (ADR 0036). */
  const pump = token.bonding_curve !== null;

  const rows: Record<string, unknown>[] = [
    { k: "Mint", v: token.mint, code: true },
    { k: "Network", v: `Solana mainnet · ${program}` },
    { k: "Created", v: `${screenDateTime(token.created_at)} UTC`, ...p.evField(ev(token.create_signature)) },
    pump
      ? {
          k: "Launchpad",
          v: "pump.fun bonding curve",
          ...(token.migrated_at === null ? {} : { note: migrated({ when: screenDateTime(token.migrated_at) }), ...p.evField(ev(token.migrate_signature), "noteEv") }),
        }
      : {
          k: "Launchpad",
          v: token.launchpad ?? noLaunchpad({}),
          note: token.launchpad === null ? noLaunchpadNote({}) : launchpadNote({ launchpad: token.launchpad }),
          ...p.evField(ev(token.create_signature), "noteEv"),
        },
    {
      k: "Market cap",
      v: marketCap === undefined ? "not read" : usd(marketCap.value),
      ...(top?.at === undefined ? {} : { note: isMarketHistorySource(top.source) ? peakFromHistory({ value: usd(top.value), day: screenDate(top.at), provider: sourceName(top.source) }) : peak({ value: usd(top.value), day: screenDate(top.at) }) }),
    },
    { k: "Volume 24h", v: volume === undefined ? "not read" : usd(volume.value) },
    {
      k: "Liquidity",
      v: liquidity === undefined ? "not read" : usd(liquidity.value),
      ...(liquidity?.pool === undefined
        ? {}
        : p.labelOf(liquidity.pool)?.startsWith("PumpSwap ") === true
          ? { note: p.labelOf(liquidity.pool) ?? "" }
          : pump
            ? { note: poolNote({ pair: `${p.symbol()}/SOL` }) }
            : {}),
    },
    {
      k: "Holders",
      v: holderDisplay?.label ?? p.holderCount(),
      ...(holderDisplay?.note !== undefined || p.conflictNote("holder_count") !== undefined
        ? { note: holderDisplay?.note ?? p.conflictNote("holder_count") }
        : opened?.values.holder_count !== undefined
          ? { note: snapshot({ value: opened.values.holder_count.toLocaleString("en-US"), day: screenDate(opened.taken_at) }) }
          : p.market("holder_count")?.source === "jupiter"
            ? { note: perSource({ source: "Jupiter" }) }
            : {}),
    },
    ...(marketActivity ? [{ k: "Last active day", v: marketActivity.at ? screenDate(marketActivity.at) : "No active day observed", note: `Active days have at least 1% of the busiest day's volume (${sourceName(marketActivity.source)}).` }] : []),
    { k: "Deployer", v: short(token.creator), addr: true, note: pump ? deployerNote({}) : payerNote({}), ...p.evField(ev(token.create_signature), "noteEv") },
    ...(links.length === 0 ? [] : [{ k: "Public links", v: links.join(" · "), note: linksNote({}) }]),
  ];

  const findings = overviewFindings(p).map(f => ({ level: f.level, text: f.headline_text ?? f.text, ...p.evField(f.headline_evidence) }));
  const gaps = overviewGaps(p).map(g => ({ tag: g.kind === "source_unavailable" ? "partial" : "open", text: g.overview_text ?? g.text, ...p.evField(g.evidence) }));

  const marketSources = [marketCap, volume, liquidity, marketActivity, p.market("peak_market_cap_usd"), ...p.readings("holder_count"), p.market("observed_holder_count")].filter(m => m !== undefined).map(m => m.source);
  const mintRead = p.facts.account_reads.find(r => r.kind === "mint");
  const metadata = p.facts.account_reads.find(r => r.kind === "metadata" && r.outcome === "ok");
  const history = p.facts.market_path;
  const daysAfter = (at: string | null): number | null => at === null ? null :
    Math.max(0, Math.round((Date.parse(at.slice(0, 10)) - Date.parse(token.created_at.slice(0, 10))) / 86_400_000));
  return {
    payload: {
      name: token.name,
      symbol: `$${token.symbol}`,
      ...(metadata !== undefined && metadata.slot !== null && metadata.observed.name !== undefined && metadata.observed.symbol !== undefined ? { identity: {
        name: metadata.observed.name, symbol: metadata.observed.symbol, account: metadata.account, slot: metadata.slot, source: metadata.source,
        read_at: metadata.read_at, ...(metadata.observed.invalid_utf8 ? { invalid_utf8: true } : {}),
      } } : {}),
      ...(history === undefined ? {} : { market_chart: {
        window_days: 30 as const, points: history.path, peak_day: daysAfter(history.peak_at), last_active_day: daysAfter(history.last_active_at),
        pool_url: poolPage(history.source, history.pool), read_at: history.read_at,
      } }),
      chips: ["Solana", ...(pump ? [token.migrated_at === null ? "pump.fun" : "pump.fun -> PumpSwap"] : token.launchpad === null ? [] : [token.launchpad])],
      intro: intro({}),
      token: rows,
      findings,
      gaps,
    },
    sources: p.sources([...(mintRead === undefined ? [] : [mintRead.source]), token.source, ...marketSources]),
  };
}

const rank = (gap: { kind: string; reason?: string | undefined }): number =>
  gap.kind === "capture_missing" ? 10 : (PRIORITY[gap.reason ?? ""] ?? 20);
