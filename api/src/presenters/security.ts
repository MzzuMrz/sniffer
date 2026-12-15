import { concentrationMetricsSchema } from "../contract/accounting.js";
import { screenDate, screenDateTime, usd } from "../format/index.js";
import type { Check } from "../domain/analysis.js";
import { template } from "../text/templates.js";
import type { Presenting } from "./context.js";

/** 03 Token security: one row per check, with its state, result, explanation and source. */
const T = {
  mint: template("present.security.mint", (p: { symbol: string; pump: boolean }) => `No account can mint new ${p.symbol}.${p.pump ? " pump.fun revokes it at creation." : ""}`, [{ symbol: "GRAIN", pump: true }]),
  mintSet: template("present.security.mint_set", () => "An account can still mint new supply.", [{}]),
  freeze: template("present.security.freeze", () => "No account can freeze holder balances.", [{}]),
  freezeSet: template("present.security.freeze_set", () => "An account can still freeze holder balances.", [{}]),
  immutable: template("present.security.immutable", () => "The onchain metadata fields cannot be updated. Content served by external image or metadata URLs may still change.", [{}]),
  mutable: template("present.security.mutable", () => "The update authority can still change name, symbol, image and links.", [{}]),
  unknownMetadata: template("present.security.metadata_unknown", () => "The metadata account could not be read on this pass; whether it can change is not known.", [{}]),
  noFees: template(
    "present.security.no_fees",
    (p: { symbol: string }) => `${p.symbol} uses the original SPL Token program, which has no transfer-fee or transfer-hook extensions.`,
    [{ symbol: "GRAIN" }],
  ),
  noFees2022: template(
    "present.security.no_fees_2022",
    (p: { symbol: string }) => `${p.symbol} uses the Token-2022 program with no transferFeeConfig, transferHook, permanentDelegate, defaultAccountState, nonTransferable or pausableConfig extension observed.`,
    [{ symbol: "QUILL" }],
  ),
  fees: template("present.security.fees", (p: { extensions: string }) => `The mint carries Token-2022 extensions that act on transfers: ${p.extensions}.`, [{ extensions: "transferFeeConfig" }]),
  concentration: template(
    "present.security.concentration",
    (p: { pct: string; group?: string; members?: string; ties?: string; groupPct?: string }) =>
      `The ten largest eligible holders own ${p.pct} of total supply. Pools and identified services are excluded from the ranking; unclassified program accounts remain included.${
        p.group === undefined ? "" : ` ${p.group} alone, ${p.members} wallets ${p.ties ?? "joined by the links on the map"}, holds ${p.groupPct}.`
      }`,
    [{ pct: "34.6%", group: "Cluster A", members: "four", ties: "joined by one common funder and one direct token transfer between them", groupPct: "18.4%" }, { pct: "9.8%" }],
  ),
  liquidity: template(
    "present.security.liquidity",
    (p: { burned: boolean; sell: number; impact: number | null; spot: number | null }) =>
      `${p.burned ? "The migration burned the observed LP tokens." : "LP burn was not verified."} ${p.impact === null ? "Pool reserves were not read; price impact is unknown." : `Selling ${p.sell}% of total supply implies about ${p.impact}% average execution impact and a ${p.spot}% final spot-price drop in a constant-product model without fees.`}`,
    [{ burned: true, sell: 2, impact: 8, spot: 16 }],
  ),
  score: template(
    "present.security.score",
    (p: { measures: string; ignores: string }) =>
      `This provider scores ${p.measures}. It does not look at ${p.ignores}, which is where this case's findings are.`,
    [{ measures: "authorities, LP status and top-holder share", ignores: "wallet relationships, deployer history or social accounts" }],
  ),
  scoreMissing: template("present.security.score_missing", () => "The provider did not answer on this read; no score is shown.", [{}]),
  thirdParty: template(
    "present.security.third_party",
    (p: { provider: string; measures: string; ignores: string }) =>
      `${p.provider} reports ${p.measures}. It gives no score, and it does not look at ${p.ignores}. Shown as a contrast to the chain reads above, never combined with them.`,
    [{ provider: "GoPlus", measures: "which token functions an authority can still use, the top holders and the supply", ignores: "wallet relationships, deployer history or social accounts" }],
  ),
  thirdPartyMissing: template("present.security.third_party_missing", (p: { provider: string }) => `${p.provider} did not answer on this read; its check is not shown.`, [{ provider: "GoPlus" }]),
  thirdPartyOff: template(
    "present.security.third_party_off",
    (p: { provider: string }) => `${p.provider} was not asked: it is off in this deployment until its terms allow this use.`,
    [{ provider: "GoPlus" }],
  ),
  thirdPartyNone: template("present.security.third_party_none", (p: { provider: string }) => `${p.provider} answered with no check of this token; nothing of it is shown.`, [{ provider: "GoPlus" }]),
  thirdPartySays: template(
    "present.security.third_party_says",
    (p: { items: string }) => `per the provider: ${p.items}`,
    [{ items: "no mint or freeze authority · metadata immutable" }],
  ),
  thirdPartyDiffers: template("present.security.third_party_differs", (p: { count: number }) => `differs from the chain read on ${p.count} point${p.count === 1 ? "" : "s"}`, [{ count: 1 }]),
  offchain: template(
    "present.security.offchain",
    (p: { claim: boolean }) =>
      `${p.claim ? "The project says there is no team allocation. " : ""}We cannot check agreements or wallets that never touched the token.`,
    [{ claim: true }, { claim: false }],
  ),
};

const join = (items: readonly string[], last: "and" | "or"): string =>
  items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} ${last} ${items.at(-1) ?? ""}`;

/** How a score provider's source is named on screen. */
const SCORE_SOURCE: Record<string, string> = { "demo-score-provider": "external provider (demo)" };

export function presentSecurity(p: Presenting): { payload: Record<string, unknown>; sources: string[] } {
  const checks = p.analysis.checks.map(check => row(p, check));
  return {
    payload: { checks, ...concentrationField(p) },
    sources: p.sources(p.analysis.checks.filter(c => c.state !== "unverified").map(c => c.source)),
  };
}

function row(p: Presenting, check: Check): Record<string, unknown> {
  const o = check.observed;
  const read = `read ${screenDateTime(check.read_at)}`;
  const symbol = p.symbol();
  const pump = p.facts.token.launchpad === "pump.fun";
  const token2022 = p.facts.token.token_program === "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
  switch (check.check) {
    case "mint_authority":
      return { state: check.state, name: "Mint authority", result: check.state === "clear" ? "Revoked" : check.state === "unverified" ? "Not read" : "Set", text: check.state === "clear" ? T.mint({ symbol, pump }) : T.mintSet({}), source: `mint account · ${read}` };
    case "freeze_authority":
      return { state: check.state, name: "Freeze authority", result: check.state === "clear" ? "Revoked" : check.state === "unverified" ? "Not read" : "Set", text: check.state === "clear" ? T.freeze({}) : T.freezeSet({}), source: `mint account · ${read}` };
    case "metadata_mutable":
      return {
        state: check.state,
        name: "Metadata",
        result: check.state === "clear" ? "Immutable" : check.state === "unverified" ? "Not verified" : "Mutable",
        text: check.state === "clear" ? T.immutable({}) : check.state === "unverified" ? T.unknownMetadata({}) : T.mutable({}),
        source:
          check.state === "unverified"
            ? `metadata account · read failed`
            : token2022
              ? `mint account · tokenMetadata ${o["is_mutable"] === false ? "with no update authority" : "with an update authority"}`
              : `metadata account · isMutable = ${String(o["is_mutable"])}`,
      };
    case "transfer_fees":
      return {
        state: check.state,
        name: "Transfer fees",
        result: check.state === "unverified" ? "Not read" : o["applicable"] === false ? "Not applicable" : check.state === "clear" ? "None" : "Present",
        text: check.state === "unverified" ? "Token-2022 extensions were not read: permanentDelegate, defaultAccountState and transfer controls remain unverified." : check.state === "detected" ? T.fees({ extensions: (o["extensions"] as string[]).join(", ") }) : token2022 ? T.noFees2022({ symbol }) : T.noFees({ symbol }),
        source: "mint owner program",
      };
    case "holder_concentration": {
      if (check.state === "unverified") return { state: check.state, name: "Holder concentration", result: "Unavailable", text: String(o["reason"]), source: "holder balances and mint supply" };
      const pct = Number(o["top10_pct_total_supply"] ?? o["top10_pct_excluding_known"]);
      const group = (o["groups"] as { label: string; members: number; pct: number; funders?: number; transfers?: number; mixed?: number }[] | undefined)?.[0];
      return {
        state: check.state,
        name: "Holder concentration",
        result: `${pct.toFixed(1)}% in the top 10`,
        text: T.concentration({
          pct: `${pct.toFixed(1)}%`,
          ...(group === undefined
            ? {}
            : {
                group: group.label,
                members: ["zero", "one", "two", "three", "four", "five", "six"][group.members] ?? String(group.members),
                ties: tiesOf(group),
                groupPct: `${group.pct.toFixed(1)}%`,
              }),
        }),
        source: `holder snapshot ${screenDate(check.read_at)} · see Holder connections`,
      };
    }
    case "liquidity": {
      const liquidity = o["liquidity_usd"] as string | null;
      return {
        state: check.state,
        name: "Liquidity",
        result: `${liquidity === null ? "not read" : usd(liquidity)}${o["lp_burned"] === true ? ", LP burned" : ""}`,
        text: T.liquidity({
          burned: o["lp_burned"] === true,
          sell: Number(o["sell_pct"]),
          impact: o["price_impact_pct"] === null ? null : Number(o["price_impact_pct"]),
          spot: o["final_spot_price_drop_pct"] === null ? null : Number(o["final_spot_price_drop_pct"]),
        }),
        source: p.facts.history_reads === undefined ? "migration tx" : `migration tx; reserve snapshot ${String(o["reserve_read_at"] ?? "unknown")}; liquidity ${String(o["liquidity_source"] ?? "not read")} at ${String(o["liquidity_read_at"] ?? "unknown")}; market cap ${String(o["market_cap_source"] ?? "not read")} at ${String(o["market_cap_read_at"] ?? "unknown")}. Market values and reserve reads may come from different instants.`,
        ...p.evField(check.evidence),
      };
    }
    case "third_party_score": {
      if (check.state === "unverified") {
        return { state: check.state, name: "Provider score", result: "Not available", text: T.scoreMissing({}), source: `${check.source} · did not answer` };
      }
      const measures = o["measures"] as string[];
      const ignores = o["ignores"] as string[];
      return {
        state: check.state,
        name: "Provider score",
        result: `${String(o["value"])} / ${String(o["scale"])} from ${String(o["provider"])}`,
        text: T.score({ measures: join(measures, "and"), ignores: join(ignores, "or") }),
        source: `${SCORE_SOURCE[check.source] ?? check.source} · fetched ${screenDate(check.read_at)} · shown with its source`,
      };
    }
    case "third_party_check": {
      const provider = String(o["provider"]);
      if (check.state === "unverified" && o["not_queried"] === true) {
        return { state: check.state, name: `${provider} check`, result: "Not asked", text: T.thirdPartyOff({ provider }), source: `${provider} · off in this deployment` };
      }
      if (check.state === "unverified") {
        /* An answer without this token is not a provider that did not answer: the gap's kind says which. */
        const none = p.analysis.gaps.find(g => g.id === check.gap)?.kind === "unverifiable";
        return none
          ? { state: check.state, name: `${provider} check`, result: "No check of this token", text: T.thirdPartyNone({ provider }), source: `${provider} · fetched ${screenDateTime(check.read_at)} · no check of this token` }
          : { state: check.state, name: `${provider} check`, result: "Not available", text: T.thirdPartyMissing({ provider }), source: `${provider} · did not answer` };
      }
      const says = o["says"] as { mint_authority?: string; freeze_authority?: string; metadata_mutable?: boolean; transfer_fee?: boolean };
      const items = [
        says.mint_authority === undefined ? "" : says.mint_authority === "absent" ? "no mint authority" : "mint authority set",
        says.freeze_authority === undefined ? "" : says.freeze_authority === "absent" ? "no freeze authority" : "freeze authority set",
        says.metadata_mutable === undefined ? "" : says.metadata_mutable ? "metadata mutable" : "metadata immutable",
        says.transfer_fee === undefined ? "" : says.transfer_fee ? "transfer fee" : "no transfer fee",
      ].filter(t => t !== "");
      /* Where it disagrees with the chain, the discrepancy findings say each point; the chain read stands. */
      const differences = p.analysis.findings.filter(f => f.rule === "finding.third_party_discrepancy" && f.text.startsWith(`${provider} `));
      const measures = o["measures"] as string[];
      return {
        state: check.state,
        name: `${provider} check`,
        result: differences.length > 0 ? T.thirdPartyDiffers({ count: differences.length }) : T.thirdPartySays({ items: items.join(" · ") }),
        text: [T.thirdParty({ provider, measures: join(measures, "and"), ignores: join(o["ignores"] as string[], "or") }), ...differences.map(f => f.text)].join(" "),
        source: `${provider} · fetched ${screenDateTime(check.read_at)} · shown with its source`,
        ...p.evField(differences.flatMap(f => f.evidence)),
        provider: { id: String(o["provider_id"]), name: provider, url: String(o["url"]), measures, fetched_at: check.read_at },
      };
    }
    case "offchain_allocations":
      return {
        state: "unverified",
        name: "Off-chain allocations",
        result: "Not verifiable",
        text: T.offchain({ claim: ((o["claims"] as string[] | undefined)?.length ?? 0) > 0 }),
        source: "no source available",
      };
  }
}

/** What joins a group, in words: its common funders, direct token transfers and two-way flows. */
function tiesOf(group: { funders?: number; transfers?: number; mixed?: number }): string {
  const n = (k: number) => ["no", "one", "two", "three", "four", "five", "six"][k] ?? String(k);
  const parts = [
    ...((group.funders ?? 0) > 0 ? [`${n(group.funders ?? 0)} common funder${group.funders === 1 ? "" : "s"}`] : []),
    ...((group.transfers ?? 0) > 0 ? [`${n(group.transfers ?? 0)} direct token transfer${group.transfers === 1 ? "" : "s"} between them`] : []),
    ...((group.mixed ?? 0) > 0 ? [`${n(group.mixed ?? 0)} two-way flow${group.mixed === 1 ? "" : "s"} between them`] : []),
  ];
  return parts.length === 0 ? "joined by the links on the map" : `joined by ${parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1) ?? ""}`}`;
}

export function concentrationField(p: Presenting): Record<string, unknown> {
  const check = p.analysis.checks.find(c => c.check === "holder_concentration");
  if (p.facts.history_reads === undefined || check === undefined || check.state === "unverified") return {};
  return { concentration: concentrationMetricsSchema.parse({
    top10_pct_total_supply: check.observed["top10_pct_total_supply"], denominator_raw: check.observed["denominator_raw"], denominator: "total_supply",
    excluded: check.observed["excluded"], unclassified_programs_included: check.observed["unclassified_programs_included"], read_at: check.read_at,
  }) };
}
