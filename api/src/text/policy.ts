/**
 * Language policy (rule 6 and rule 2): generated text never states a verdict, never advises a
 * trade, and never claims a common owner from funding. Describing a trade ("bought 6.9%", "dev
 * buy", "sells 2.0%") is a fact and stays allowed. Word-for-word quotes of evidence (a post, a
 * bio) are excluded: they are marked with `quote()` and say what the source said.
 */

export type PolicyRule = { id: string; pattern: RegExp; why: string };

/** Verdict words: forbidden as words in any generated text. */
export const VERDICT_TERMS: readonly PolicyRule[] = [
  { id: "scam", pattern: /\bscam(s|mer|mers|my)?\b/i, why: "verdict" },
  { id: "rug", pattern: /\brug(s|ged|ging|gers?|pulls?|[- ]pulls?|[- ]pulled)?\b/i, why: "verdict" },
  { id: "insider", pattern: /\binsiders?\b/i, why: "verdict about people, not wallets" },
  { id: "fraud", pattern: /\bfraud(s|ulent|sters?)?\b/i, why: "verdict" },
  { id: "honeypot", pattern: /\bhoney ?pots?\b/i, why: "verdict" },
  { id: "safe", pattern: /\b(safe|safer|safest|safely|unsafe)\b/i, why: "verdict about the token" },
  { id: "guaranteed", pattern: /\bguarantee(d|s)\b/i, why: "promise" },
  { id: "legit", pattern: /\b(legit|illegitimate)\b/i, why: "verdict" },
  { id: "trustworthy", pattern: /\b(trustworthy|untrustworthy|trusted)\b/i, why: "verdict" },
  { id: "clean", pattern: /\bclean\b/i, why: "verdict (case B: the engine never calls a token clean)" },
  { id: "dump", pattern: /\b(dump|dumps|dumped|dumping|pump[- ]and[- ]dump)\b/i, why: "verdict about intent" },
  { id: "ponzi", pattern: /\bponzi\b/i, why: "verdict" },
  { id: "red-flag", pattern: /\b(red|green) flags?\b/i, why: "verdict" },
  { id: "own-score", pattern: /\b(our|threadline|risk|safety|trust) (score|rating)s?\b/i, why: "rule 6: no score of our own" },
];

/** Trade advice: buy and sell are only forbidden as a recommendation. */
export const ADVICE_PATTERNS: readonly PolicyRule[] = [
  {
    id: "should-trade",
    pattern: /\b(should|must|better|recommend(ed|s)?(\s+to)?|consider|time to)\s+(buy|sell|buying|selling|exit|enter)\b/i,
    why: "advice",
  },
  { id: "trade-now", pattern: /\b(buy|sell)\s+(now|signal|signals|rating|zone|opportunity|recommendation)\b/i, why: "advice" },
  { id: "strong-buy", pattern: /\b(strong|good|great)\s+(buy|sell)\b/i, why: "advice" },
  { id: "trade-the-token", pattern: /\b(buy|sell)\s+(the|this)\s+(token|dip|coin)\b/i, why: "advice" },
  { id: "ape", pattern: /\bape\s+in\b/i, why: "advice" },
];

/**
 * Claims or suggestions that two wallets have the same owner. Forbidden in every generated text,
 * hypotheses included (rule 2; phase 2: "no text of links, findings or summary states or suggests
 * that two wallets have the same owner"). A hypothesis may say where funds may come from, never who
 * is behind them.
 */
export const OWNERSHIP_CLAIMS: readonly PolicyRule[] = [
  {
    id: "same-owner",
    pattern: /\b(same|one|single|common|shared) (owners?|ownership|person|people|operators?|entity|entities|team|individual|actor|controllers?|hands)\b/i,
    why: "rule 2: funding never states or suggests a common owner",
  },
  {
    id: "controlled-by",
    pattern: /\b(operated|controlled|owned|run|managed|held) by (the same|one|a single|a common)\b/i,
    why: "rule 2",
  },
  {
    id: "controls",
    pattern: /\b(controls?|owns?|runs?|operates?) (both|the deployer|the funder|the other|these wallets|all of them|each other)\b/i,
    why: "rule 2",
  },
  {
    id: "belongs-to",
    pattern: /\bbelongs? to (the same|one|a single|a common) (person|owner|operator|team|entity|individual|actor|group)\b/i,
    why: "rule 2",
  },
  { id: "alt-wallets", pattern: /\b(alts?|sybil|sock[- ]?puppets?|burner|insider) wallets?\b/i, why: "rule 2" },
  { id: "one-and-the-same", pattern: /\bone and the same\b/i, why: "rule 2" },
  {
    id: "share-owner",
    pattern: /\bshare (an?|one|the same|a common|a single) (owners?|operators?|controllers?|person|team|entity|wallet owner)\b/i,
    why: "rule 2",
  },
  { id: "common-control", pattern: /\b(common|joint|shared) control\b|\bunder (the same|one|a single) control\b/i, why: "rule 2" },
  { id: "wallet-owner", pattern: /\b(same|one|single|common) wallet owners?\b/i, why: "rule 2" },
];

/** The rule-2 caveat says what funding does not show; it is the one sentence that names an owner. */
export const FUNDING_CAVEAT = "Funding shows a relationship between the two wallets. On its own it does not show that one person controls both.";

/* ---- quotes ------------------------------------------------------------------------------------ */

const OPEN = "";
const CLOSE = "";
const OPEN_VERBATIM = "";
const CLOSE_VERBATIM = "";

/** Marks a word-for-word quote of evidence. The policy skips it; the final text shows it in quotes. */
export const quote = (text: string): string => `${OPEN}${text}${CLOSE}`;

/**
 * Marks a value shown exactly as a source wrote it, without quote marks (a profile bio in a
 * key-value row, a service label). The policy skips it like a quote.
 */
export const verbatim = (text: string): string => `${OPEN_VERBATIM}${text}${CLOSE_VERBATIM}`;

/** Removes quoted and verbatim spans, for checking. */
export const withoutQuotes = (marked: string): string =>
  marked
    .replace(new RegExp(`${OPEN}[^${CLOSE}]*${CLOSE}`, "g"), " ")
    .replace(new RegExp(`${OPEN_VERBATIM}[^${CLOSE_VERBATIM}]*${CLOSE_VERBATIM}`, "g"), " ");

/** The text as shown: quotes become plain double quotes, verbatim marks disappear. */
export const plain = (marked: string): string =>
  marked.replaceAll(OPEN, '"').replaceAll(CLOSE, '"').replaceAll(OPEN_VERBATIM, "").replaceAll(CLOSE_VERBATIM, "");

/** The spans of a marked text that are quotes or verbatim values, as shown. */
export const quotedSpans = (marked: string): string[] =>
  [...marked.matchAll(new RegExp(`(?:${OPEN}([^${CLOSE}]*)${CLOSE})|(?:${OPEN_VERBATIM}([^${CLOSE_VERBATIM}]*)${CLOSE_VERBATIM})`, "g"))].map(
    m => (m[1] !== undefined ? `"${m[1]}"` : (m[2] ?? "")),
  );

export type Violation = { rule: string; match: string };

/** What a text (with quote marks) breaks. No level is exempt from any rule. */
export function violations(marked: string): Violation[] {
  const checked = withoutQuotes(marked).replace(FUNDING_CAVEAT, " ");
  const rules = [...VERDICT_TERMS, ...ADVICE_PATTERNS, ...OWNERSHIP_CLAIMS];
  const found: Violation[] = [];
  for (const rule of rules) {
    const match = rule.pattern.exec(checked);
    if (match !== null) found.push({ rule: rule.id, match: match[0] });
  }
  return found;
}
