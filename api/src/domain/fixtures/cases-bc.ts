import { loadCaseFile, type CaseFile } from "../case-file.js";
import { caseFactsSchema, type CaseFacts } from "../facts.js";

/*
 * Cases B and C of docs/backend/cases.md as engine input. The JSON blocks there carry both the
 * facts of a case and what the engine is expected to conclude; this module splits them. Facts come
 * from token, wallets, transactions, holdings, other_launches, market and social, plus the reads
 * that `evidence` and `checks` describe (an account read at a slot, a read that failed). The
 * expectations (links, groups, findings, gaps, modules, check states) are returned apart and are
 * never fed to the engine.
 */

export type CaseExpectations = Pick<CaseFile, "links" | "groups" | "findings" | "gaps" | "modules" | "checks" | "evidence">;

const TX_SOURCE = "helius-rpc";

export function caseFacts(id: "B" | "C"): { facts: CaseFacts; expected: CaseExpectations; file: CaseFile } {
  const file = loadCaseFile(id);
  const readAt = file.token.read_at;
  const create = file.transactions.find(tx => tx.kind === "create" && tx.moves.some(m => m.asset === file.token.mint));
  const migrate = file.transactions.find(tx => tx.kind === "migrate");
  if (create === undefined) throw new Error(`case ${id} has no create transaction for its mint`);

  const accountReads: CaseFacts["account_reads"] = file.evidence.flatMap(e => {
    if (e.kind !== "account") return [];
    const kind = e.summary.startsWith("metadata") ? ("metadata" as const) : ("mint" as const);
    const observed =
      kind === "mint"
        ? { mint_authority: file.token.mint_authority, freeze_authority: file.token.freeze_authority, owner_program: file.token.token_program, extensions: [] }
        : { is_mutable: file.token.metadata_mutable ?? undefined };
    return [{ account: e.account, kind, slot: e.slot, outcome: "ok" as const, observed: stripUndefined(observed), source: e.source, read_at: e.read_at }];
  });

  /* Reads that failed, as the unverified checks describe them ("…(metadata): HTTP 429 after 3 retries"). */
  const sourceReads: CaseFacts["source_reads"] = [];
  for (const check of file.checks.filter(c => c.state === "unverified")) {
    const [source, detail] = check.source.split(/:\s(.+)/);
    if (check.check === "metadata_mutable") {
      accountReads.push({
        account: file.token.mint,
        kind: "metadata",
        slot: null,
        outcome: /429/.test(detail ?? "") ? "rate_limited" : "error",
        detail: detail ?? check.source,
        observed: {},
        source: "solana-rpc",
        read_at: check.read_at,
      });
    } else if (check.check === "third_party_score") {
      sourceReads.push({
        module: "security",
        what: "third-party score",
        outcome: /timeout/.test(detail ?? "") ? "timeout" : "error",
        detail: detail ?? check.source,
        source: source ?? "third-party",
        read_at: check.read_at,
      });
    }
  }

  /* Case C's narrative: "La API de X contestó 429 en todos los reintentos (G-02)". The JSON block has
     no field for a failed social read, so it is stated here, from the text of cases.md. */
  if (id === "C") {
    sourceReads.push({
      module: "social",
      what: "profile history and mentions of the mint",
      outcome: "rate_limited",
      detail: "429 on every retry",
      source: "x-api",
      read_at: readAt,
    });
  }

  const social: CaseFacts["social"] =
    file.social === undefined
      ? null
      : {
          platform: "x",
          account_id: file.social.account_id,
          linked_by: ["metadata_link"],
          profiles: [],
          posts: file.social.posts.map(post => {
            const capture = file.evidence.find(e => e.kind === "social" && post.evidence.includes(e.alias));
            const text = capture === undefined ? "" : (/"(.+)"/.exec(capture.summary)?.[1] ?? capture.summary);
            return {
              post_id: post.post_id,
              created_at: post.created_at,
              text,
              mentions: [],
              claims: /dev bought nothing/.test(text) ? (["no_dev_buy"] as const).slice() : [],
              pinned: false,
              state: post.state,
              delete_event_at: post.delete_event,
              capture:
                capture?.kind === "social"
                  ? { archive: "wayback", capture_url: capture.capture_url, captured_at: capture.captured_at, post_url: capture.post_url }
                  : null,
              last_check: { at: post.last_check.at, result: post.last_check.result },
              source: "x-api",
              read_at: readAt,
            };
          }),
          captures: file.evidence.flatMap(e =>
            e.kind === "social" ? [{ archive: "wayback", captured_at: e.captured_at, capture_url: e.capture_url }] : [],
          ),
          mentions: null,
        };

  const facts: CaseFacts = {
    case_id: id,
    cutoff: file.cutoff,
    token: {
      mint: file.token.mint,
      name: file.token.name,
      symbol: file.token.symbol,
      decimals: file.token.decimals,
      supply_raw: file.token.supply_raw,
      token_program: file.token.token_program,
      launchpad: "pump.fun",
      created_at: file.token.created_at,
      create_signature: create.signature,
      creator: file.token.creator,
      bonding_curve: file.token.bonding_curve,
      migrated_at: file.token.migrated_at,
      migrate_signature: migrate?.signature ?? null,
      pool: file.token.pool,
      lp_burned: file.token.lp_burned,
      links: file.social === undefined ? {} : { x: file.social.linked_by.replace(/^metadata link (\S+).*$/, "$1") },
      source: file.token.source,
      read_at: readAt,
    },
    wallets: file.wallets.map(w => ({ address: w.address, labels: w.labels })),
    transactions: file.transactions.map(tx => ({ ...tx, source: TX_SOURCE, read_at: readAt })),
    inflow_summaries: [],
    holdings: file.holdings.map(h => ({ owner: h.owner, raw: h.raw, source: "solana-rpc", read_at: h.read_at })),
    account_reads: accountReads,
    source_reads: sourceReads,
    market: file.market.flatMap(m =>
      m.field === "holder_count" || m.field === "market_cap_usd" ? [{ field: m.field, value: m.value, source: m.source, read_at: m.read_at }] : [],
    ),
    scores: [],
    launches: file.other_launches.map(l => {
      const evidence = file.evidence.find(e => e.alias === l.evidence);
      const signature = evidence?.kind === "tx" ? evidence.signatures[0] : undefined;
      if (signature === undefined) throw new Error(`case ${id}: launch ${l.symbol} has no create transaction`);
      return {
        mint: l.mint,
        symbol: l.symbol,
        creator: file.token.creator,
        created_at: l.created_at,
        create_signature: signature,
        dev_bought_raw: l.dev_bought_raw,
        dev_holds_raw: l.dev_holds_raw,
        dev_sells: [],
        peak_market_cap_usd: null,
        market_cap_usd: l.market_cap_usd,
        source: TX_SOURCE,
        read_at: readAt,
      };
    }),
    social,
    snapshots: [],
    offchain_claims: [],
    aliases: file.evidence.map(e => ({ alias: e.alias, key: e.key })),
  };
  const parsed = caseFactsSchema.safeParse(facts);
  if (!parsed.success) throw new Error(`case ${id} facts are invalid: ${parsed.error.message}`);
  const { links, groups, findings, gaps, modules, checks, evidence } = file;
  return { facts: parsed.data, expected: { links, groups, findings, gaps, modules, checks, evidence }, file };
}

function stripUndefined<T extends Record<string, unknown>>(value: T): T {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as T;
}
