/**
 * The closed list of differences between case 0142 as the engine derives it and as web/js/data.js
 * writes it. Every other value of FIXTURE and EVIDENCE comes out of the engine and the presenters
 * exactly as data.js has it, key order included.
 *
 * Each difference is tied to an evidence rule of the PRD or to a datum that cannot be derived from
 * the facts, and states the engine's value. The reconstruction test applies this list to data.js
 * and expects the engine's output to be equal to the result; the parity test and the e2e test serve
 * the mock with the same list applied. docs/backend/engine.md documents every id (a test checks it).
 */

export type DifferenceKind = "text" | "ev" | "extra" | "value";

export type Change = {
  /** `FIXTURE.<module>.<path>` or `EVIDENCE.<alias>[.<field>]`, array indexes as numbers. */
  path: string;
  /** The engine's value. */
  value: unknown;
  /** When the key is new in its object: the key it goes before (the presenter's key order). */
  before?: string;
};

export type Difference = {
  id: string;
  title: string;
  kind: DifferenceKind;
  /** The evidence rule that requires it, or why data.js's value cannot be derived. */
  because: string;
  changes: Change[];
};

const FUNDING_CAVEAT = "Funding shows a relationship between the two wallets. On its own it does not show that one person controls both.";

export const GRAIN_DIFFERENCES: readonly Difference[] = [
  {
    id: "D-01",
    title: "Every funding link says that funding is not ownership",
    kind: "text",
    because:
      "Rule 2 (shared funding never claims a shared owner; the caveat says so). data.js says it on f-subj only; f-w2 and f-w3 replace it with another caveat. The engine keeps their caveat and puts the rule's sentence first.",
    changes: [
      { path: "FIXTURE.holders.links.1.caveat", value: `${FUNDING_CAVEAT} A common funder can also be a service paying out to several clients.` },
      { path: "FIXTURE.holders.links.2.caveat", value: `${FUNDING_CAVEAT} Fresh wallets are common on launch day and are not evidence by themselves.` },
    ],
  },
  {
    id: "D-02",
    title: "f-w3 names where it bought",
    kind: "text",
    because:
      "Wording. One template writes every funding link; data.js says \"on the bonding curve\" for f-w2 and leaves it out for f-w3, with the same facts. Same meaning, same evidence.",
    changes: [
      { path: "FIXTURE.holders.links.2.reason", value: "Funded with 22.00 SOL at 17:09, bought 7.4% on the bonding curve at 17:10. No activity before that day." },
    ],
  },
  {
    id: "D-03",
    title: "Only one of the three funded wallets is new",
    kind: "text",
    because:
      "Not derivable: data.js contradicts itself. The holder links say \"no activity before that day\" of E41x only, the social timeline calls the three wallets fresh and the summary says they have no earlier history. The facts follow the links (9cTe and 3a7F were first seen in February and January), so the engine says \"three wallets\" and, in the summary (D-17), \"One of them had no earlier activity\".",
    changes: [
      { path: "FIXTURE.social.timeline.1.onchain", value: "5Lf1…a9F3 funds three wallets; they buy 18.4% by 17:10" },
    ],
  },
  {
    id: "D-04",
    title: "The b7-c22 link cites its withdrawals",
    kind: "ev",
    because:
      "Golden rule (a link carries evidence or a gap). In data.js b7-c22 has neither. The engine cites the two exchange withdrawals that make the link, as one piece of evidence (E-27).",
    changes: [{ path: "FIXTURE.holders.links.6.ev", value: ["E-27"], before: "reason" }],
  },
  {
    id: "D-05",
    title: "Holders not drawn on the map",
    kind: "value",
    because:
      "Not derivable: data.js subtracts the 13 nodes of the map from 2,317 holders, but two of them (the deployer and Hq7m) hold 0% and are not holders. 2,317 - 11 = 2,306.",
    changes: [{ path: "FIXTURE.holders.supply.4.label", value: "2,306 others" }],
  },
  {
    id: "D-06",
    title: "Price impact of a 2% sell",
    kind: "value",
    because:
      "Not derivable: selling 2% of supply into a pool that holds 21.7% gets an average price 2 / 23.7 = 8.4% below the pool price (constant product). No reading of the facts gives data.js's 7%.",
    changes: [
      {
        path: "FIXTURE.security.checks.5.text",
        value:
          "The migration burned the observed LP tokens. Selling 2% of total supply implies about 8% average execution impact and a 16% final spot-price drop in a constant-product model without fees.",
      },
    ],
  },
  {
    id: "D-07",
    title: "The funder connection cites the earlier fundings",
    kind: "ev",
    because:
      "Golden rule. The connection states that the funder funded the deployer before MOSS and TALLOW; the engine cites those two transfers (E-17, E-20) next to E-03 and E-13.",
    changes: [{ path: "FIXTURE.deployer.connections.0.ev", value: ["E-03", "E-13", "E-17", "E-20"] }],
  },
  {
    id: "D-08",
    title: "The Kp2v hypothesis cites what it rests on",
    kind: "ev",
    because:
      "Golden rule. A hypothesis is tied to evidence or a gap; data.js shows it bare. The engine cites Kp2v's funding from the exchange and its two launches (E-23, E-24, E-26); the open question stays as the gap G-07.",
    changes: [
      { path: "FIXTURE.deployer.connections.1.ev", value: ["E-23", "E-24", "E-26"] },
      { path: "FIXTURE.summary.blocks.2.items.1.ev", value: ["E-23", "E-24", "E-26"], before: "why" },
    ],
  },
  {
    id: "D-09",
    title: "Indications and hypotheses of the summary cite their evidence",
    kind: "ev",
    because:
      "Golden rule. data.js lists the evidence of the summary's facts but not of its indications and hypotheses. The engine cites, for coordination, the fundings, the buys and the transfer between members; for the pattern, the creates and sells of MOSS and TALLOW; for the same operator, the two-way flow.",
    changes: [
      { path: "FIXTURE.summary.blocks.1.items.0.ev", value: ["E-05", "E-06", "E-07", "E-08", "E-16"], before: "why" },
      { path: "FIXTURE.summary.blocks.1.items.1.ev", value: ["E-18", "E-19", "E-21", "E-22"], before: "why" },
      { path: "FIXTURE.summary.blocks.2.items.0.ev", value: ["E-03", "E-13"], before: "why" },
    ],
  },
  {
    id: "D-10",
    title: "The promotions cite the profile captures",
    kind: "ev",
    because:
      "Golden rule. That the account promoted MOSS and TALLOW under earlier usernames is shown by the captures of its profile as @mossmarkets and @tallow_sol (S-03, S-04). data.js cites S-01, a later post that names neither launch: the overview finding now cites the captures, and the summary fact, which also states the post, cites the three.",
    changes: [
      { path: "FIXTURE.overview.findings.2.ev", value: ["S-03", "S-04"] },
      { path: "FIXTURE.summary.blocks.0.items.2.ev", value: ["S-01", "S-03", "S-04"] },
    ],
  },
  {
    id: "D-11",
    title: "The deployer's funding ends at an exchange: a gap",
    kind: "extra",
    because:
      "Rule 4 (every trace that leaves the chain or is cut produces a gap). The trace back from the deployer ends at Exchange hot wallet 7; data.js lists no gap for it. Case B has the same gap (its G-01).",
    changes: [
      {
        path: "FIXTURE.summary.gaps",
        value: [
          { tag: "trace", text: "40 SOL into 8eZ1…44dQ from Ua4r…Tx61." },
          { tag: "trace", text: "Destination of the 91 SOL bridged out on 04-02." },
          { tag: "trace", text: "The deployer's funding ends at Exchange hot wallet 7: the exchange customer is not visible onchain." },
          { tag: "link", text: "Whether Kp2v…9sTx shares a funding source with the deployer." },
          { tag: "social", text: "Profile captures for 03-13 to 04-01." },
          { tag: "off-chain", text: "Any team allocation outside the token's own wallets." },
        ],
      },
    ],
  },
  {
    id: "D-12",
    title: "Evidence items of the case",
    kind: "value",
    because: "Not derivable: the count is the evidence the case holds, 18 in data.js and 31 once D-04 and D-07 to D-10 add theirs (account reads are not counted until C15).",
    changes: [{ path: "FIXTURE.cases.cases.0.evidence", value: "31 items" }],
  },
  {
    id: "D-13",
    title: "E-12's signature",
    kind: "value",
    because: "Not derivable: data.js shortens E-12 to 7be2…d4c0, and 0 is not a base58 character. The facts use a valid signature that ends in d4c9.",
    changes: [{ path: "EVIDENCE.E-12.ref", value: "7be2…d4c9" }],
  },
  {
    id: "D-14",
    title: "New evidence",
    kind: "extra",
    because:
      "Consequence of D-04 and D-07 to D-10, and of the fact that the deployer has three earlier launches (E-18, E-21, E-25). Aliases follow ADR 0013: data.js's aliases stay, new evidence takes E-17 onward and S-03 onward in time order.",
    changes: [
      { path: "EVIDENCE.E-17", value: { kind: "tx", at: "2026-01-07 21:10", text: "5Lf1…a9F3 -> D3a9…7e2c · 10.00 SOL", ref: "d8nC…Cgh9" } },
      { path: "EVIDENCE.E-18", value: { kind: "tx", at: "2026-01-08 15:02", text: "pump.fun create of MOSS, creator D3a9…7e2c", ref: "YDUC…aySj" } },
      { path: "EVIDENCE.E-19", value: { kind: "tx", at: "2026-01-08 21:01", text: "D3a9…7e2c sells MOSS for 6.10 SOL", ref: "2hKi…ctXU" } },
      { path: "EVIDENCE.E-20", value: { kind: "tx", at: "2026-02-01 19:44", text: "5Lf1…a9F3 -> D3a9…7e2c · 8.00 SOL", ref: "vcfu…gQsx" } },
      { path: "EVIDENCE.E-21", value: { kind: "tx", at: "2026-02-02 12:20", text: "pump.fun create of TALLOW, creator D3a9…7e2c", ref: "Cbgv…s6yG" } },
      { path: "EVIDENCE.E-22", value: { kind: "tx", at: "2026-02-03 07:31", text: "D3a9…7e2c sells TALLOW for 2.05 SOL", ref: "SfXu…GBR5" } },
      { path: "EVIDENCE.E-23", value: { kind: "tx", at: "2026-02-05 10:00", text: "Exchange hot wallet 7 -> Kp2v…9sTx · 9.00 SOL", ref: "zvKG…Nrkz" } },
      { path: "EVIDENCE.E-24", value: { kind: "tx", at: "2026-02-09 16:20", text: "pump.fun create of FERN, creator Kp2v…9sTx", ref: "A3p3…U3CY" } },
      { path: "EVIDENCE.E-25", value: { kind: "tx", at: "2026-02-19 18:00", text: "pump.fun create of BRINE, creator D3a9…7e2c", ref: "7xbb…z7ki" } },
      { path: "EVIDENCE.E-26", value: { kind: "tx", at: "2026-02-21 14:05", text: "pump.fun create of BRACKEN, creator Kp2v…9sTx", ref: "2HjT…LyBG" } },
      {
        path: "EVIDENCE.E-27",
        value: {
          kind: "tx",
          at: "2026-03-12 18:31 to 18:33",
          text: "two withdrawals from Exchange hot wallet 3 to B7f3…5c8R and 22c8…7f15 · 45.00 SOL",
          ref: "2 transactions",
        },
      },
      { path: "EVIDENCE.S-03", value: { kind: "social", at: "2026-01-05 10:00", text: "profile of account 1749203381 as @mossmarkets", ref: "archive capture" } },
      { path: "EVIDENCE.S-04", value: { kind: "social", at: "2026-02-01 10:00", text: "profile of account 1749203381 as @tallow_sol", ref: "archive capture" } },
    ],
  },
  {
    id: "D-15",
    title: "Hypotheses about funds, not about who is behind the wallets",
    kind: "text",
    because:
      "Rule 2, as phase 2 sets it: no text of links, findings or summary states or suggests that two wallets have the same owner, hypotheses included. data.js words the two hypotheses as \"operated by the same person or team\" and \"belongs to the same operator\"; the engine words them as where the funds may come from, with the same evidence and the same \"Would be supported by\".",
    changes: [
      { path: "FIXTURE.summary.blocks.2.items.0.text", value: "The funder's and the deployer's funds may come from a common source upstream of 8eZ1…44dQ." },
      { path: "FIXTURE.summary.blocks.2.items.1.text", value: "Kp2v…9sTx's funds may come from the same chain of wallets as the deployer's." },
    ],
  },
  {
    id: "D-16",
    title: "A token transfer is an indication, never a fact",
    kind: "value",
    because:
      "Rule 1 as the hardening stage reads it (audit, Anexo A 1; ADR 0008 amended): that a transfer happened is a fact, that the two wallets are related is an inference, and the receiver cannot refuse a transfer. Both token-transfer links of GRAIN are indications; w2 -> w4 (1.2% to a new wallet) still joins Cluster A, and its caveat says why without calling the transfer strong evidence.",
    changes: [
      { path: "FIXTURE.holders.links.3.level", value: "indication" },
      {
        path: "FIXTURE.holders.links.3.caveat",
        value: "The receiving wallet was new and the transfer moved real supply, so the group counts four wallets. It still totals 18.4%. A transfer shows that supply moved, not why.",
      },
      { path: "FIXTURE.holders.links.4.level", value: "indication" },
    ],
  },
  {
    id: "D-17",
    title: "The coordination finding says what was observed",
    kind: "text",
    because:
      "Rule 6 (no verdicts), hardening (audit P3): \"acted in coordination\" works as a verdict. The finding says how many wallets got SOL from the funder and when, and how soon each bought after its own funding; each funding must come before the buy. Same level, same evidence.",
    changes: [
      {
        path: "FIXTURE.summary.blocks.1.items.0.text",
        value:
          "In Cluster A, three wallets received SOL from 5Lf1…a9F3 between 17:06 and 17:09, and each bought within one minute of its funding. One of them had no earlier activity. One direct token transfer joins two of them.",
      },
    ],
  },
  {
    id: "D-18",
    title: "The deployer's earlier launches, in numbers",
    kind: "text",
    because: "Rule 6, hardening (audit, Anexo A 8): \"a pattern of fast, full exits\" reads as a verdict. The finding says the numbers the module already shows.",
    changes: [{ path: "FIXTURE.summary.blocks.1.items.1.text", value: "In 2 of its 3 earlier launches, the deployer sold its entire allocation within 24 hours." }],
  },
  {
    id: "D-19",
    title: "The block of facts is titled with the level's name",
    kind: "text",
    because: "Rule 6, hardening (audit, Anexo A 8): \"Verified\" reads as a judgment about the token; the block holds findings at the level fact.",
    changes: [{ path: "FIXTURE.summary.blocks.0.title", value: "Facts" }],
  },
  {
    id: "D-20",
    title: "Concentration says what joins the group",
    kind: "text",
    because: "Rule 6, hardening (audit, Anexo A 8): \"four related wallets\" asserts a relationship; the check says what the links are (a common funder, a direct token transfer).",
    changes: [
      {
        path: "FIXTURE.security.checks.4.text",
        value: "The ten largest eligible holders own 34.6% of total supply. Pools and identified services are excluded from the ranking; unclassified program accounts remain included. Cluster A alone, four wallets joined by one common funder and one direct token transfer between them, holds 18.4%.",
      },
    ],
  },
  {
    id: "D-21",
    title: "An account linked by the metadata says who listed it",
    kind: "extra",
    because:
      "Not derivable from rule text, required by the hardening stage (audit III): the token's creator writes the metadata and can list any account, a celebrity's included. The row says the listing does not show that the account took part.",
    changes: [{ path: "FIXTURE.social.account.2.note", value: "listed by the token's creator; it does not show that the account took part", before: "ev" }],
  },
  {
    id: "D-22", title: "Funding returns cite both legs and unresolved sources name the missing transaction", kind: "ev",
    because: "Rule 1 (C36 / ADR 0040): a return needs its incoming funding transaction; the shared-source hypothesis must say which inflow needs resolution.",
    changes: [
      { path: "FIXTURE.summary.blocks.0.items.1.ev", value: ["E-03", "E-10", "E-13"] },
      { path: "FIXTURE.summary.blocks.2.items.0.why", value: "Would be supported by: the sender and signature of the unresolved 40 SOL inflow upstream of 8eZ1, showing a direct origin at the deployer." },
      { path: "FIXTURE.deployer.launches.3.dev", value: "direct sales observed: 2.0%, transferred 1.1% to recipient addresses" },
    ],
  },
  {
    id: "D-23", title: "Metadata immutability and supply denominators have explicit scope", kind: "text",
    because: "Rule 6: onchain metadata immutability cannot guarantee immutable content at external URLs. A funding percentage must name the supply snapshot it uses.",
    changes: [
      { path: "FIXTURE.security.checks.2.text", value: "The onchain metadata fields cannot be updated. Content served by external image or metadata URLs may still change." },
      { path: "FIXTURE.funding.groups.1.hops.1.note", value: "dev buy, 3.1% of current supply" },
    ],
  },
  {
    id: "D-24", title: "Earlier launches distinguish three sale intervals", kind: "text",
    because: "Wording: the timestamps establish when the first sale occurred, the span of observed sales and, where observed, when cumulative sales reached the allocation size.",
    changes: [
      { path: "FIXTURE.deployer.launches.0.dev", value: "sold 100% of allocation size in observed swaps · launch to first sale: about 5.9 h · one observed sale · launch to allocation-sized sales: about 5.9 h" },
      { path: "FIXTURE.deployer.launches.1.dev", value: "sold 100% of allocation size in observed swaps · launch to first sale: about 19.1 h · one observed sale · launch to allocation-sized sales: about 19.1 h" },
      { path: "FIXTURE.deployer.launches.2.dev", value: "sold 60% of allocation size in observed swaps · launch to first sale: about 6.6 d · first to last observed sale: about 12.9 d" },
    ],
  },
];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** Reads a dotted path (`FIXTURE.holders.links.1.caveat`) of `{ FIXTURE, EVIDENCE }`. */
export function readPath(root: unknown, path: string): unknown {
  let node: unknown = root;
  for (const step of path.split(".")) {
    if (Array.isArray(node)) node = node[Number(step)];
    else if (isRecord(node)) node = node[step];
    else return undefined;
  }
  return node;
}

/**
 * Applies the differences to `{ FIXTURE, EVIDENCE }` in place. A change must change something:
 * an entry whose value data.js already has is stale and fails, so the list stays closed.
 */
export function applyDifferences(root: { FIXTURE: unknown; EVIDENCE: unknown }, differences: readonly Difference[] = GRAIN_DIFFERENCES): void {
  for (const difference of differences) {
    for (const change of difference.changes) {
      const steps = change.path.split(".");
      const key = steps.at(-1) ?? "";
      const parent = readPath(root, steps.slice(0, -1).join("."));
      const before = readPath(root, change.path);
      if (JSON.stringify(before) === JSON.stringify(change.value)) {
        throw new Error(`${difference.id}: ${change.path} already has the engine's value; remove the entry`);
      }
      if (Array.isArray(parent)) {
        parent[Number(key)] = change.value;
      } else if (isRecord(parent)) {
        if (key in parent || change.before === undefined) parent[key] = change.value;
        else {
          if (!(change.before in parent)) throw new Error(`${difference.id}: ${change.path} goes before ${change.before}, which is not there`);
          const entries = Object.entries(parent);
          for (const k of Object.keys(parent)) Reflect.deleteProperty(parent, k);
          for (const [k, v] of entries) {
            if (k === change.before) parent[key] = change.value;
            parent[k] = v;
          }
        }
      } else {
        throw new Error(`${difference.id}: ${change.path} has no parent in data.js`);
      }
    }
  }
}

/** Every path the list changes, for the tests that report which values differ. */
export const differencePaths = (differences: readonly Difference[] = GRAIN_DIFFERENCES): string[] =>
  differences.flatMap(d => d.changes.map(c => c.path));

/**
 * The same list as a classic script for data.js's scope: it rewrites FIXTURE and EVIDENCE in place,
 * as applyDifferences does. The parity test runs it after data.js in the mock's vm, and the e2e test
 * appends it to the data.js it serves, so the mock shows what the engine derives. web/ is not touched.
 */
export function differencesScript(differences: readonly Difference[] = GRAIN_DIFFERENCES): string {
  const changes = differences.flatMap(d => d.changes);
  return `
;(function (changes) {
  var roots = { FIXTURE: FIXTURE, EVIDENCE: EVIDENCE };
  changes.forEach(function (change) {
    var steps = change.path.split(".");
    var key = steps.pop();
    var parent = roots[steps.shift()];
    steps.forEach(function (step) { parent = parent[step]; });
    if (Array.isArray(parent)) { parent[Number(key)] = change.value; return; }
    if (key in parent || !change.before) { parent[key] = change.value; return; }
    var entries = Object.entries(parent);
    Object.keys(parent).forEach(function (k) { delete parent[k]; });
    entries.forEach(function (entry) {
      if (entry[0] === change.before) parent[key] = change.value;
      parent[entry[0]] = entry[1];
    });
  });
})(${JSON.stringify(changes)});
`;
}

/**
 * The same changes for the React build, where FIXTURE and EVIDENCE are module bindings: a hook the page
 * calls with them before it renders (web/src/contract.js). For the backend's browser test only.
 */
export function differencesHook(differences: readonly Difference[] = GRAIN_DIFFERENCES): string {
  return `globalThis.THREADLINE_PATCH_FIXTURE = function (roots) { var FIXTURE = roots.FIXTURE, EVIDENCE = roots.EVIDENCE;${differencesScript(differences)}};`;
}
