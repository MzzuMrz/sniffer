/* The case in short, derived on the page from the modules the API already serves, in the shape the API
   will answer GET /cases/{id}/signals with (contract-changes.md C26, docs/signals/prompt.md):
   { gist, counts, complete, items: [{ id, kind, title, why, level, ev, module }], more }.
   Only what the payloads say with a known meaning becomes a signal: a security check's state (detected,
   clear, context, unverified), a group of linked wallets with its share of supply, a gap left open. The
   case's findings come along with their evidence level, never sorted into "off" or "fine" by guessing at
   their words. No score is computed: the counts are how many lines each group has, nothing more. */

/** The modules the simple view reads. */
export const SIGNAL_MODULES = ["security", "holders", "summary", "social", "funding"];
const OPEN = ["ready", "partial"];
const PENDING = ["queued", "building"];
/** A group of linked wallets is worth a line from this share of supply (docs/signals/prompt.md, linked-share). */
export const LINKED_SHARE_MIN = 10;
/** Open gaps listed as "we can't check": the rest stay in the full case file. */
const MAX_GAPS = 4;

/** A third-party score is never a signal: it keeps its source and stays in Token security (rule 6). */
const isThirdPartyScore = c => /\bscore\b/i.test(c.name || "") || /\bscore\b/i.test(c.result || "");

/* A check that needs context is not "fine": it gets its own group, as security marks it [~]. */
const CHECK_KIND = { detected: "off", clear: "ok", context: "ctx", unverified: "na" };

function securitySignals(d) {
  return (d.checks || []).filter(c => CHECK_KIND[c.state] && !isThirdPartyScore(c)).map((c, i) => ({
    id: `check-${i}`,
    kind: CHECK_KIND[c.state],
    title: `${c.name}: ${c.result}`,
    why: c.text || "",
    /* A check reads the token's own accounts; "not verifiable" is no level at all. */
    level: c.state === "unverified" ? null : "fact",
    ev: c.ev || [],
    module: "security",
  }));
}

function groupSignals(d) {
  const strong = (d.links || []).filter(l => l.level !== "weak");
  const level = strong.length > 0 && strong.every(l => l.level === "fact") ? "fact" : "indication";
  const ev = [...new Set(strong.flatMap(l => l.ev || []))].slice(0, 4);
  return (d.supply || [])
    .filter(s => String(s.cls || "").split(" ").includes("clu") && Number(s.pct) >= LINKED_SHARE_MIN)
    .map((s, i) => ({
      id: `group-${i}`,
      kind: "off",
      title: `Linked wallets hold ${s.pct}% of the supply`,
      why: `${s.label.charAt(0).toUpperCase()}${s.label.slice(1)}: wallets tied by transactions (shared funding or direct transfers), not by timing alone. A common funder does not prove a common owner.`,
      level,
      ev,
      module: "holders",
    }));
}

function gapSignals(d) {
  return (d.gaps || []).slice(0, MAX_GAPS).map((g, i) => ({
    id: `gap-${i}`,
    kind: "na",
    title: g.text,
    why: "",
    level: null,
    ev: g.ev || [],
    module: "summary",
  }));
}

/** The case's findings with their evidence level, as the research summary lists them. */
function findingsOf(d) {
  return (d.blocks || []).flatMap(b => (b.items || []).map(item => ({ level: b.level, text: item.text, why: item.why || "", ev: item.ev || [] })));
}

/** A timeline from what the case read: the social module's own (chain and account side by side), or the funding trace. */
function timelineOf(payloads) {
  const social = payloads.social?.timeline || [];
  if (social.length > 0) {
    return social.map(t => ({
      when: t.when,
      text: t.onchain || t.account || "",
      kind: t.onchain ? "chain" : "account",
      gone: Boolean(t.gone),
      note: t.accNote || "",
      ev: t.onEv || t.accEv || [],
    }));
  }
  return (payloads.funding?.groups || []).flatMap(g => (g.hops || []).map(h => ({
    when: h.when,
    text: `${h.from} -> ${h.to}${h.amount ? ` · ${h.amount}` : ""}`,
    kind: "chain",
    gone: false,
    note: h.note || "",
    ev: h.ev || [],
  })));
}

/**
 * @param {Record<string, object>} payloads  module id -> payload, for the modules that are ready or partial
 * @param {Record<string, string>} statuses  module id -> status
 */
export function deriveSignals(payloads, statuses = {}) {
  const items = [
    ...(payloads.holders ? groupSignals(payloads.holders) : []),
    ...(payloads.security ? securitySignals(payloads.security) : []),
    ...(payloads.summary ? gapSignals(payloads.summary) : []),
  ];
  /* A module that failed: what it would have said is a thing we could not check, never left out in silence. */
  for (const m of ["security", "holders"]) {
    if (statuses[m] === "failed") {
      items.push({ id: `failed-${m}`, kind: "na", title: m === "security" ? "The token's security checks could not be read this time" : "The holder list could not be read this time", why: "", level: null, ev: [], module: m });
    }
  }
  const order = { off: 0, ctx: 1, ok: 2, na: 3 };
  items.sort((a, b) => order[a.kind] - order[b.kind]);
  const counts = { off: 0, ctx: 0, ok: 0, na: 0 };
  for (const s of items) counts[s.kind] += 1;
  return {
    gist: null,
    counts,
    complete: SIGNAL_MODULES.every(m => !PENDING.includes(statuses[m])),
    items,
    more: 0,
    findings: payloads.summary ? findingsOf(payloads.summary) : [],
    timeline: timelineOf(payloads),
    derived: true,
  };
}

/** Whether a module can be read for the simple view now. */
export const readable = status => OPEN.includes(status);
