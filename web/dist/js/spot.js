/* ---------------------------------------------------------------- spot the cluster
   Eight holders, four of them linked to the funder. Two exchange-funded wallets are the trap:
   same timing, but exchange withdrawals are shared by thousands of users. */
const SPOT = [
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
    why: "Shared funding source, then the largest single buy of the group." },
];
const spot = { picked: new Set(), checked: false };
const spotEl = document.getElementById("spot-game");
document.getElementById("spot-funder").textContent = A.funder;

function spotVerdict(w) {
  const picked = spot.picked.has(w.id);
  if (w.linked) return picked ? ["fact", "Linked · you found it"] : ["hypothesis", "Linked · missed"];
  if (picked) return [w.kind === "weak" ? "weak" : "unverified", "Not linked · false positive"];
  return ["clear", w.kind === "weak" ? "Weak link only · left out" : "Not linked"];
}

function spotCard(w) {
  const picked = spot.picked.has(w.id);
  const [st_, label] = spot.checked ? spotVerdict(w) : [];
  const verdict = spot.checked ? `<div class="verdict">${st(st_, label)}<p>${w.why}</p>${w.ev ? `<span class="ev">${w.ev.join("] [")}</span>` : ""}</div>` : "";
  const cls = spot.checked && !w.linked && !picked ? "wcard out" : "wcard";
  return `<button type="button" class="${cls}" data-w="${w.id}" aria-pressed="${picked}" ${spot.checked ? 'aria-disabled="true"' : ""}>
    <span class="top"><span class="who">${w.addr}</span><span class="pick">${picked ? "[x] picked" : "[ ] pick"}</span></span>
    <span class="pct">holds ${w.pct}% of supply</span>
    <ul>${w.clues.map(c => `<li>${c}</li>`).join("")}</ul>${verdict}</button>`;
}

function spotResult() {
  const found = SPOT.filter(w => w.linked && spot.picked.has(w.id)).length;
  const wrong = SPOT.filter(w => !w.linked && spot.picked.has(w.id));
  const trapped = wrong.some(w => w.kind === "weak");
  const head = found === 4 && !wrong.length ? "4 of 4, no false positives. That is the whole group."
    : `${found} of 4 linked wallets found, ${wrong.length} false positive${wrong.length === 1 ? "" : "s"}.`;
  const trap = trapped ? "<p>The exchange-funded pair is the classic trap: two wallets funded minutes apart look related, but an exchange pays out to thousands of people. Threadline shows that link as weak and keeps it out of every group.</p>" : "";
  return `<span class="score">${head}</span>
    <p>Cluster A is ${A.subject}, ${A.w3}, ${A.w2} and ${A.w4}: 18.4% of supply, tied by one funder and one direct token transfer. Funding shows a relationship between wallets; on its own it does not prove one person controls them.</p>
    ${trap}<button class="btn ghost" type="button" id="spot-map">See it on the holder map</button>`;
}

function renderSpot() {
  document.getElementById("spot-cards").innerHTML = SPOT.map(spotCard).join("");
  spotEl.classList.toggle("checked", spot.checked);
  const n = spot.picked.size;
  document.getElementById("spot-count").textContent = spot.checked ? "Picks locked. Reset to try again."
    : n ? `${n} wallet${n === 1 ? "" : "s"} picked.` : "Pick at least one wallet.";
  document.getElementById("spot-check").disabled = spot.checked || !n;
  const result = document.getElementById("spot-result");
  result.hidden = !spot.checked;
  result.innerHTML = spot.checked ? spotResult() : "";
}

spotEl.addEventListener("click", e => {
  const card = e.target.closest("[data-w]");
  if (card && !spot.checked) {
    const id = card.dataset.w;
    spot.picked.has(id) ? spot.picked.delete(id) : spot.picked.add(id);
    renderSpot();
    spotEl.querySelector(`[data-w="${id}"]`).focus();
    return;
  }
  if (e.target.id === "spot-check" && spot.picked.size) { spot.checked = true; renderSpot(); }
  if (e.target.id === "spot-reset") { spot.picked.clear(); spot.checked = false; renderSpot(); }
  if (e.target.id === "spot-map") { stopTour(); show("holders"); document.getElementById("demo").scrollIntoView(); }
});
renderSpot();

