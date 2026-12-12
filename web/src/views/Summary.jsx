/* 01. summary, the answer. What the case comes to, in the order it is read: the API's one-line gist
   when it has one; what looks off; the findings, by how well each is supported; what needs context; and
   what is still to check, said once. What looks fine, the case's timeline and the closing note are in the
   detailed PDF (step 9, lib/report.js). The answer
   never reads better than its proof: a check security marks [~] is never filed under "looks fine". Every line carries its level,
   its evidence and the node that holds the detail. The lines come from GET /cases/{id}/signals where the
   API has the whole case (C26), and are derived from the modules otherwise (lib/signals.js). */
import { T } from "../components/Addr.jsx";
import { useEffect, useState } from "react";
import { api } from "../contract.js";
import { deriveSignals, readable, SIGNAL_MODULES } from "../lib/signals.js";
import { nodeLabel, nodeOf } from "../lib/nodes.js";
import { track } from "../lib/track.js";
import { Evs, GapList, St } from "../components/ui.jsx";
import { SummaryBlocks } from "./common.jsx";

/** The signals of the open case: the API's (C26) where it answers for the whole case, derived otherwise. */
function useSignals(app, summary) {
  const [state, setState] = useState(null);
  const { caseId, buildId, statuses } = app;
  const key = SIGNAL_MODULES.map(m => `${m}:${statuses[m] || ""}`).join(",");

  useEffect(() => {
    let alive = true;
    (async () => {
      const open = SIGNAL_MODULES.filter(m => m !== "summary" && readable(statuses[m]));
      const [read, fromApi] = await Promise.all([
        Promise.all(open.map(m => api.getModule(caseId, m, { buildId }).then(r => [m, r.ok ? r.data : null], () => [m, null]))),
        typeof api.getSignals === "function" ? api.getSignals(caseId, { buildId }).then(r => r, () => null) : Promise.resolve(null),
      ]);
      if (!alive) return;
      const payloads = { ...Object.fromEntries(read.filter(([, d]) => d)), summary };
      const derived = deriveSignals(payloads, statuses);
      /* What a partial read left out, module by module: it belongs in Still to check too. */
      const notRead = Object.entries(payloads).filter(([m]) => statuses[m] === "partial").flatMap(([m, p]) =>
        (Array.isArray(p?.gaps) ? p.gaps : []).filter(g => g.tag === "partial").map(g => ({ tag: "not read", text: `${nodeLabel(nodeOf(m))}: ${g.text}`, ev: g.ev || [] })));
      /* The API's lines (C26) where it has the whole case; the timeline still comes from the modules. A case
         built before the API computed lines answers none: then the page derives them, as on the mock. */
      const signals = fromApi && fromApi.ok && fromApi.data.complete && fromApi.data.items.length > 0
        ? { ...derived, gist: fromApi.data.gist, complete: true, items: fromApi.data.items, more: fromApi.data.more, derived: false }
        : derived;
      setState({ caseId, buildId, signals: { ...signals, notRead } });
    })();
    return () => { alive = false; };
    /* Read again when a module it reads changes status (`key`); `statuses` is a new object on every event. */
  }, [caseId, buildId, key, summary]);

  return state && state.caseId === caseId && state.buildId === buildId ? state.signals : null;
}

/** One line: what it says, its level, and on demand why, with its evidence and the node that holds it. */
function Signal({ s }) {
  const [open, setOpen] = useState(false);
  const node = nodeOf(s.module);
  const hasMore = Boolean(s.why) || (s.ev && s.ev.length > 0) || Boolean(node);
  return (
    <li className="sig" data-signal={s.id}>
      {/* Read like security: the level in a fixed column at the left, the line, and "why" at its end. */}
      <div className="sig-line">
        <span className="sig-level">{s.level ? <St kind={s.level} /> : null}</span>
        <span className="sig-title"><T>{s.title}</T></span>
        {hasMore ? (
          <button className="link sig-more" type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? "hide" : "why"}</button>
        ) : <span />}
      </div>
      {open ? (
        <div className="sig-why">
          {s.why || s.ev?.length ? <p><T>{s.why}</T><Evs ids={s.ev} /></p> : null}
          {node ? (
            <a className="link" href={`#${node.id}`} onClick={() => track("signal_opened", { module: node.id })}>{`→ ${nodeLabel(node)}`}</a>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** A group of lines under a check's mark: [!] looks off, [·] looks fine. A count of lines is not a score. */
function Group({ kind, mark, title, items }) {
  if (!items.length) return null;
  return (
    <section className="sig-group" data-kind={kind} aria-label={title}>
      <p className="label"><St kind={mark}>{`${title} · ${items.length}`}</St></p>
      <ul className="sigs">{items.map(s => <Signal key={s.id} s={s} />)}</ul>
    </section>
  );
}


/** What a line is about, to tell when a check and a gap name the same thing ("off-chain allocations"). */
const topic = t => String(t).toLowerCase().replace(/[^a-z]/g, "");

export function Summary({ d, app }) {
  const signals = useSignals(app, d);
  const items = signals?.items || [];
  const of = kind => items.filter(s => s.kind === kind);
  /* What could not be checked is said once, in Still to check: the summary's own gaps, the checks that
     could not be done (unless a gap already names the same thing), and what partial reads left out. */
  const gaps = [...(d.gaps || [])];
  for (const s of of("na").filter(x => !x.id.startsWith("gap-"))) {
    const same = gaps.find(g => g.tag && topic(s.title).includes(topic(g.tag)));
    if (same) same.ev = [...new Set([...(same.ev || []), ...(s.ev || [])])];
    else gaps.push({ tag: s.id.startsWith("failed-") ? "not read" : "check", text: s.title, ev: s.ev });
  }
  gaps.push(...(signals?.notRead || []));
  return (
    <>
      <div id="case-signals">
        {signals?.gist ? <p className="gist">{signals.gist}</p> : null}
        {signals && !signals.complete ? <p className="dim sig-note">Still reading this token: lines appear as its modules finish.</p> : null}
        <Group kind="off" mark="detected" title="Looks off" items={of("off")} />
      </div>
      <SummaryBlocks blocks={d.blocks} withWhy />
      <div className="sig-after">
        <Group kind="ctx" mark="context" title="Needs context" items={of("ctx")} />
        {gaps.length ? (
          <section className="sig-group gaps-all" data-kind="na" aria-label="Still to check">
            <p className="label">Still to check</p>
            <GapList items={gaps} />
          </section>
        ) : null}
        {signals?.more > 0 ? <p className="dim sig-note">{`${signals.more} more lines in the modules.`}</p> : null}
      </div>
    </>
  );
}
