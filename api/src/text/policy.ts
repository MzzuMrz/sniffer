/**
 * Language policy (rule 6 and rule 2): generated text never states a verdict, never advises a
 * trade, and never claims a common owner from funding. Describing a trade ("bought 6.9%", "dev
 * buy", "sells 2.0%") is a fact and stays allowed. Word-for-word quotes of evidence (a post, a
 * bio) are excluded: they are marked with `quote()` and say what the source said.
 */

export type PolicyRule = { id: string; pattern: RegExp; why: string };

/** Verdict words: forbidden as words in any generated text. */
export const VERDICT_TERMS: readonly PolicyRule[] = [
  { id: "scam", pattern: /\bscam(s|med|ming|mer|mers|my)?\b/i, why: "verdict" },
  { id: "rug", pattern: /\brug(s|ged|ging|gers?|pull(s|ed|ing)?|[- ]pull(s|ed|ing)?)?\b/i, why: "verdict" },
  { id: "insider", pattern: /\binsiders?\b/i, why: "verdict about people, not wallets" },
  { id: "fraud", pattern: /\bfraud(s|ulent|sters?)?\b/i, why: "verdict" },
  { id: "honeypot", pattern: /\bhoney[- ]?pots?\b/i, why: "verdict" },
  { id: "safe", pattern: /\b(safe|safer|safest|safely|unsafe)\b/i, why: "verdict about the token" },
  { id: "guaranteed", pattern: /\bguarantee(d|s)\b/i, why: "promise" },
  { id: "legit", pattern: /\b(legit|illegitimate)\b/i, why: "verdict" },
  { id: "trustworthy", pattern: /\b(trustworthy|untrustworthy|trusted)\b/i, why: "verdict" },
  { id: "clean", pattern: /\bclean\b/i, why: "verdict (case B: the engine never calls a token clean)" },
  { id: "dump", pattern: /\b(dump|dumps|dumped|dumping|pump[- ]and[- ]dump)\b/i, why: "verdict about intent" },
  { id: "ponzi", pattern: /\bponzi\b/i, why: "verdict" },
  { id: "red-flag", pattern: /\b(red|green) flags?\b/i, why: "verdict" },
  { id: "own-score", pattern: /\b(our|threadline|risk|safety|trust) (score|rating)s?\b/i, why: "rule 6: no score of our own" },
  /* Hardening (audit P5): verdicts in other words. */
  { id: "intent", pattern: /\b(malicious|suspicious|nefarious|shady|sketchy|predatory|manipulat(ed|es|ing|ion|ive))\b/i, why: "verdict about intent" },
  { id: "danger", pattern: /\b(danger(ous)?|high[- ]risk|risky|risk level)\b/i, why: "verdict about the token" },
  { id: "exit-liquidity", pattern: /\bexit liquidity\b/i, why: "verdict" },
  { id: "drained", pattern: /\b(drain(ed|s|ing)?|ran off with|ran away with)\b/i, why: "verdict about intent" },
  { id: "bundled", pattern: /\b(bundled|cabals?)\b/i, why: "verdict (a label for coordinated wallets)" },
  { id: "coordination", pattern: /\b(acted|acting|act|worked) in coordination\b|\bcoordinated (buy|buys|buying|group|wallets|insiders|attack)/i, why: "verdict: describe what was observed" },
  /* Spanish (the product is read in Spanish too). */
  { id: "es-verdict", pattern: /\b(estafa(s|dor|dores|da|do)?|fraude|fraudulent[oa]s?|timo|enga[nñ]o|trampa|ladr[oó]n(es)?|robo|delincuente|manipulad[oa]s?|sospechos[oa]s?|peligros[oa]s?|confiable|seguro para (comprar|invertir))\b/i, why: "verdict" },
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
  /* Hardening (audit P5): advice in other words, and in Spanish. */
  { id: "avoid", pattern: /\b(avoid|stay away from|steer clear of) (this|the) (token|coin|project)\b|\bstay away\b/i, why: "advice" },
  { id: "do-not-trade", pattern: /\b(do not|don'?t|never) (buy|sell|ape|invest)\b|\b(sell|exit) before\b/i, why: "advice" },
  { id: "es-advice", pattern: /\b(no (compres|compren|inviertas|inviertan|vendas)|(compr[aá]|vend[eé]|sal[ií]) (ya|ahora)|alejate|evit[aá] (este|esta|el|la) (token|moneda))\b/i, why: "advice" },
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
  { id: "same-guy", pattern: /\b(same|one) (guy|dev|developer|wallet holder)\b/i, why: "rule 2" },
  { id: "es-owner", pattern: /\b(mism[oa] (due[nñ]o|persona|equipo|operador|grupo)|controlad[oa]s? por)\b/i, why: "rule 2" },
];

/** The rule-2 caveat says what funding does not show; it is the one sentence that names an owner. */
export const FUNDING_CAVEAT = "Funding shows a relationship between the two wallets. On its own it does not show that one person controls both.";

/* ---- quotes ------------------------------------------------------------------------------------ */

const OPEN = "";
const CLOSE = "";
const OPEN_VERBATIM = "";
const CLOSE_VERBATIM = "";

/** The four marker characters, removed from third-party text so a value can never end its own quote (audit P6). */
const MARKERS = new RegExp(`[${OPEN}${CLOSE}${OPEN_VERBATIM}${CLOSE_VERBATIM}]`, "g");
const unmarked = (text: string): string => text.replace(MARKERS, "");

/** Marks a word-for-word quote of evidence. The policy skips it; the final text shows it in quotes. */
export const quote = (text: string): string => `${OPEN}${unmarked(text)}${CLOSE}`;

/**
 * Marks a value shown exactly as a source wrote it, without quote marks (a profile bio in a
 * key-value row, a service label). The policy skips it like a quote.
 */
export const verbatim = (text: string): string => `${OPEN_VERBATIM}${unmarked(text)}${CLOSE_VERBATIM}`;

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

/** Cyrillic and Greek letters that look like Latin ones (the common homoglyphs), mapped to Latin. */
const HOMOGLYPHS: Record<string, string> = {
  а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", ѕ: "s", і: "i", ј: "j", ӏ: "l", ԁ: "d", ԛ: "q", ԝ: "w",
  А: "A", В: "B", Е: "E", К: "K", М: "M", Н: "H", О: "O", Р: "P", С: "C", Т: "T", У: "Y", Х: "X", Ѕ: "S", І: "I", Ј: "J",
  α: "a", ο: "o", ν: "v", ρ: "p", ι: "i", κ: "k", τ: "t", υ: "u", Α: "A", Β: "B", Ε: "E", Ζ: "Z", Η: "H", Ι: "I", Κ: "K", Μ: "M", Ν: "N", Ο: "O", Ρ: "P", Τ: "T", Υ: "Y", Χ: "X",
};

/**
 * The text the rules are checked against: NFKC (full-width and ligature forms), the common
 * homoglyphs mapped to Latin, and single letters spaced or dotted out joined again ("s c a m",
 * "s.c.a.m"). The guarantee is still the templates; this only closes the obvious ways around the list.
 */
export function normalized(text: string): string {
  const latin = [...text.normalize("NFKC")].map(ch => HOMOGLYPHS[ch] ?? ch).join("");
  return latin.replace(/\b(?:[A-Za-z][ .\-_*]){2,}[A-Za-z]\b/g, run => run.replace(/[ .\-_*]/g, ""));
}

/** What a text (with quote marks) breaks. No level is exempt from any rule. */
export function violations(marked: string): Violation[] {
  const checked = normalized(withoutQuotes(marked).replace(FUNDING_CAVEAT, " "));
  const rules = [...VERDICT_TERMS, ...ADVICE_PATTERNS, ...OWNERSHIP_CLAIMS];
  const found: Violation[] = [];
  for (const rule of rules) {
    const match = rule.pattern.exec(checked);
    if (match !== null) found.push({ rule: rule.id, match: match[0] });
  }
  return found;
}
