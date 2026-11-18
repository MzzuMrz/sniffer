/* Spot the cluster. Eight holders, four of them linked to the funder. Two exchange-funded wallets are
   the trap: same timing, but exchange withdrawals are shared by thousands of users. */
import { useState } from "react";
import { A } from "../contract.js";
import { St } from "./ui.jsx";
import { MudHead } from "./Brand.jsx";

export const SPOT = [
  { id: "b7", addr: A.b7, pct: 5.5, linked: false, kind: "weak",
    clues: ["funded by an exchange withdrawal", "Exchange hot wallet 7, on 03-12", `two minutes apart from ${A.c22}`],
    why: "Timing only. Withdrawals from one exchange wallet are shared by thousands of users, so this stays a weak link and counts in no group." },
  { id: "subj", addr: A.subject, pct: 6.2, linked: true, kind: "fact", ev: ["E-05", "E-12"],
    clues: [`funded by ${A.funder}, 18.00 SOL`, "03-12 17:06, a minute before its first buy", "funded again on 03-14, 12.50 SOL"],
    why: "Shared funding source, twice, right before buying." },
  { id: "d6", addr: "6dQ2…a9e7", pct: 2.7, linked: false, kind: "clear",
    clues: ["active since 2025-08", "bought on PumpSwap on 03-16", "no transfers with other holders"],
    why: "No shared funding and no transfers with the group." },
  { id: "w2", addr: A.w2, pct: 3.6, linked: true, kind: "fact", ev: ["E-06", "E-11"],
    clues: [`funded by ${A.funder}, 16.00 SOL`, "03-12 17:07, bought 6.9% at 17:08", `sent 2.1% to ${A.inter} on 03-13`],
    why: "Shared funding source a minute before a 6.9% buy." },
  { id: "c22", addr: A.c22, pct: 3.1, linked: false, kind: "weak",
    clues: ["funded by an exchange withdrawal", "Exchange hot wallet 7, on 03-12", `two minutes apart from ${A.b7}`],
    why: "Timing only, the same trap as its pair. Close timestamps are a lead to check, not a link." },
  { id: "w4", addr: A.w4, pct: 1.2, linked: true, kind: "fact", ev: ["E-16"],
    clues: ["never received SOL from the funder", `received 1.2% GRAIN from ${A.w2}`, "on 10-18, without a swap"],
    why: "Direct token transfer from a group member. No funder needed: the tokens moved wallet to wallet." },
  { id: "a48", addr: "48aa…e1Hf", pct: 2.2, linked: false, kind: "clear",
    clues: ["active since 2025-11", "bought on the curve 03-12 17:31", "funded from its own exchange deposits"],
    why: "Bought on launch day, but nothing ties it to the funder. Buying early is not evidence by itself." },
  { id: "w3", addr: A.w3, pct: 7.4, linked: true, kind: "fact", ev: ["E-07"],
    clues: [`funded by ${A.funder}, 22.00 SOL`, "03-12 17:09, bought 7.4% at 17:10", "no activity before that day"],
    why: "Shared funding source, then the largest single buy of the group." }
];
const LINKED = SPOT.filter(w => w.linked).length;

function verdict(w, picked) {
  if (w.linked) return picked ? ["fact", "Linked · you found it"] : ["hypothesis", "Linked · missed"];
  if (picked) return [w.kind === "weak" ? "weak" : "unverified", "Not linked · false positive"];
  return ["clear", w.kind === "weak" ? "Weak link only · left out" : "Not linked"];
}

function Card({ w, picked, checked, onToggle }) {
  const [kind, label] = checked ? verdict(w, picked) : [];
  return (
    <button type="button" className={checked && !w.linked && !picked ? "wcard out" : "wcard"} data-w={w.id}
      aria-pressed={picked} aria-disabled={checked ? "true" : undefined} onClick={() => { if (!checked) onToggle(w.id); }}>
      <span className="top"><span className="who">{w.addr}</span><span className="pick">{picked ? "[x] picked" : "[ ] pick"}</span></span>
      <span className="pct">holds {w.pct}% of supply</span>
      <ul>{w.clues.map(c => <li key={c}>{c}</li>)}</ul>
      {checked ? (
        <div className="verdict">
          <St kind={kind}>{label}</St><p>{w.why}</p>{w.ev ? <span className="ev-ref">{`[${w.ev.join("] [")}]`}</span> : null}
        </div>
      ) : null}
    </button>
  );
}

function Result({ picked, onSeeMap }) {
  const found = SPOT.filter(w => w.linked && picked.has(w.id)).length;
  const wrong = SPOT.filter(w => !w.linked && picked.has(w.id));
  const trapped = wrong.some(w => w.kind === "weak");
  const head = found === LINKED && !wrong.length ? `${LINKED} of ${LINKED}, no false positives. That is the whole group.`
    : `${found} of ${LINKED} linked wallets found, ${wrong.length} false positive${wrong.length === 1 ? "" : "s"}.`;
  return (
    <>
      <span className="score">{head}</span>
      <p>Cluster A is {A.subject}, {A.w3}, {A.w2} and {A.w4}: 18.4% of supply, tied by one funder and one direct token transfer. Funding shows a relationship between wallets; on its own it does not prove one person controls them.</p>
      {trapped ? <p>The exchange-funded pair is the classic trap: two wallets funded minutes apart look related, but an exchange pays out to thousands of people. Threadline shows that link as weak and keeps it out of every group.</p> : null}
      <button className="btn ghost" type="button" id="spot-map" onClick={onSeeMap}>See it on the holder map</button>
    </>
  );
}

/** @param {{ onSeeMap: () => void }} props */
export function SpotSection({ onSeeMap }) {
  const [picked, setPicked] = useState(() => new Set());
  const [checked, setChecked] = useState(false);
  const n = picked.size;

  const toggle = id => setPicked(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const reset = () => { setPicked(new Set()); setChecked(false); };

  return (
    <section className="block" id="spot">
      <div className="wrap">
        <div className="sec-head">
          <MudHead>try it</MudHead>
          <h2>Spot the cluster.</h2>
          <p>One lead, eight holders of $GRAIN. Pick the wallets you think are linked to the funder, then check your picks against the evidence. This is the reasoning Holder connections does on every case.</p>
        </div>
        <div className={checked ? "spot checked" : "spot"} id="spot-game">
          <div className="spot-lead">
            <p><span className="addr" id="spot-funder">{A.funder}</span> sent the deployer 24.00 SOL, 18 minutes before launch. Which of these holders belong to its group?</p>
            <span className="label">Lead · E-03</span>
          </div>
          <div className="spot-cards" id="spot-cards">
            {SPOT.map(w => <Card key={w.id} w={w} picked={picked.has(w.id)} checked={checked} onToggle={toggle} />)}
          </div>
          <div className="spot-bar">
            <span className="count" id="spot-count">
              {checked ? "Picks locked. Reset to try again." : n ? `${n} wallet${n === 1 ? "" : "s"} picked.` : "Pick at least one wallet."}
            </span>
            <button className="btn" type="button" id="spot-check" disabled={checked || !n} onClick={() => setChecked(true)}>Check my picks</button>
            <button className="btn ghost" type="button" id="spot-reset" onClick={reset}>Reset</button>
          </div>
          <div className="spot-result" id="spot-result" aria-live="polite" hidden={!checked}>
            {checked ? <Result picked={picked} onSeeMap={onSeeMap} /> : null}
          </div>
        </div>
      </div>
    </section>
  );
}
