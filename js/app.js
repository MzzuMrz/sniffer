/* ======================================================================
   App shell. Talks only to `api` (mock-api.js): module status in the nav,
   module rendering with its read_at footer, the evidence drawer, and the
   forms for notes, snapshots, the shared view and watches.
   ====================================================================== */
const nav = document.getElementById("app-nav");
const main = document.getElementById("app-main");
const SPIN = ["|", "/", "-", "\\"];
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const ui = {
  caseId: api.DEMO_CASE, current: "overview", statuses: {}, spin: 0,
  link: "f-subj", linkRoute: "",
  casesCtx: { compare: "", share: null, error: "", draftNote: "" },
  watchCtx: { kind: "token", error: "", draftTarget: "" }
};

nav.innerHTML = MODULES.map((m, i) => `<button type="button" role="tab" data-mod="${m.id}" id="tab-${m.id}"><span class="n">0${i + 1}</span><span>${m.name}</span><span class="c" data-status="ready">${m.count}</span></button>`).join("") +
  `<hr class="dots sep"><div class="meta" id="case-meta">case 0142 · opened 2026-03-14<br>18 evidence items<br>no wallet connected</div>
   <div class="legend-side" aria-label="Evidence levels">${LEVELS.map(([k, d]) => `<span>${st(k)} ${d}</span>`).join("")}</div>`;

/* ---- module status in the nav ------------------------------------------------------------------ */
function paintStatuses() {
  MODULES.forEach(m => {
    const s = ui.statuses[m.id] || "ready";
    const c = nav.querySelector(`#tab-${m.id} .c`);
    c.dataset.status = s;
    c.textContent = s === "ready" ? m.count : s === "building" ? `${reduceMotion ? "" : SPIN.at(ui.spin % 4) + " "}building` : s;
  });
}
setInterval(() => {
  if (!Object.values(ui.statuses).includes("building")) return;
  ui.spin += 1;
  paintStatuses();
}, 140);

api.onStatus(e => {
  const before = ui.statuses[ui.current];
  ui.statuses = e.modules;
  paintStatuses();
  const now = ui.statuses[ui.current];
  if (now !== before) show(ui.current);
  if (Object.values(e.modules).every(s => s === "ready" || s === "partial")) {
    document.getElementById("app-status").textContent = `Case built ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC · Solana mainnet`;
  }
});

/* ---- rendering ----------------------------------------------------------------------------------- */
let renderSeq = 0;

async function show(id, focus) {
  if (!VIEWS[id]) id = "overview";
  ui.current = id;
  const seq = ++renderSeq;
  nav.querySelectorAll("button").forEach(b => {
    const on = b.dataset.mod === id;
    b.setAttribute("aria-current", on); b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1;
  });
  main.setAttribute("aria-labelledby", "tab-" + id);
  try { localStorage.setItem("tl-mod", id); } catch (e) { /* storage unavailable: nothing to remember */ }
  if (focus) document.getElementById("tab-" + id).focus();

  const status = ui.statuses[id] || "ready";
  const mod = MODULES.find(m => m.id === id);
  if (status !== "ready" && status !== "partial") { main.innerHTML = buildingView(mod, status); return; }

  const res = await api.getModule(ui.caseId, id);
  if (seq !== renderSeq) return;                       // a newer click won the race
  if (!res.ok) { main.innerHTML = buildingView(mod, res.error.code === "module_building" ? "building" : "failed"); return; }
  const ctx = await contextFor(id, res.data);
  if (seq !== renderSeq) return;
  main.innerHTML = (status === "partial" ? partialBanner(res.data) : "") + VIEWS[id](res.data, ctx) + readAtFooter(res.meta, status);
}

/* Extra state a view needs from its own endpoints. */
async function contextFor(id, d) {
  if (id === "holders") {
    const res = await api.getLink(ui.caseId, ui.link);
    ui.linkRoute = res.meta.route;
    return { link: res.ok ? res.data : d.links[0], linkRoute: ui.linkRoute };
  }
  if (id === "watchlists") {
    const [w, a] = await Promise.all([api.listWatches(), api.listAlerts()]);
    return { ...ui.watchCtx, watches: w.data, alerts: a.data };
  }
  if (id === "cases") {
    const [n, s] = await Promise.all([api.listNotes(ui.caseId), api.listSnapshots(ui.caseId)]);
    return { ...ui.casesCtx, notes: n.data, snapshots: s.data };
  }
  return {};
}

/* ---- evidence drawer ----------------------------------------------------------------------------- */
let drawerReturn = null;

async function openEvidence(evId, from) {
  const res = await api.getEvidence(ui.caseId, evId);
  if (!res.ok) return;
  const e = res.data;
  closeEvidence();
  drawerReturn = from || null;
  const citation = `${e.id} · ${e.at} UTC · ${e.text} · ${e.kind === "tx" ? "tx " : ""}${e.ref} · case ${ui.caseId}, read ${res.meta.read_at.slice(0, 10)}`;
  document.body.insertAdjacentHTML("beforeend", `
    <div class="drawer-back" id="drawer-back"></div>
    <aside class="drawer" id="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
      <div class="top"><span class="label">Evidence · ${e.kind === "tx" ? "transaction" : "social capture"}</span>
        <button class="btn ghost small" type="button" id="drawer-close">Close</button></div>
      <h4 id="drawer-title">${e.id}</h4>
      <dl class="kv">
        <dt>When</dt><dd>${e.at} UTC</dd>
        <dt>What</dt><dd>${e.text}</dd>
        <dt>${e.kind === "tx" ? "Transaction" : "Capture"}</dt><dd><code>${e.ref}</code></dd>
        <dt>Cited in</dt><dd>${e.cited_in.join(" · ") || "no module yet"}</dd>
      </dl>
      <span class="label">Citation</span>
      <div class="cite" id="cite-text">${citation}</div>
      <button class="btn ghost small" type="button" id="cite-copy" style="justify-self:start">Copy citation</button>
      <p class="dim" style="font-size:.7rem"><code>${res.meta.route}</code></p>
    </aside>`);
  document.getElementById("drawer-close").focus();
}

function closeEvidence() {
  ["drawer", "drawer-back"].forEach(id => document.getElementById(id)?.remove());
  if (drawerReturn && document.contains(drawerReturn)) drawerReturn.focus();
  drawerReturn = null;
}

function copyFrom(btn, el) {
  const done = () => { const t = btn.textContent; btn.textContent = "Copied"; setTimeout(() => (btn.textContent = t), 1400); };
  const select = () => { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); btn.textContent = "Selected"; };
  try { navigator.clipboard.writeText(el.textContent).then(done, select); } catch (err) { select(); }
}

document.addEventListener("click", e => {
  const ev = e.target.closest("button.ev[data-ev]");
  if (ev) { openEvidence(ev.dataset.ev, ev); return; }
  if (e.target.id === "drawer-close" || e.target.id === "drawer-back") closeEvidence();
  if (e.target.id === "cite-copy") copyFrom(e.target, document.getElementById("cite-text"));
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.getElementById("drawer")) closeEvidence(); });

/* ---- nav ------------------------------------------------------------------------------------------- */
nav.addEventListener("click", e => { const b = e.target.closest("button[data-mod]"); if (b) show(b.dataset.mod); });
nav.addEventListener("keydown", e => {
  if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
  e.preventDefault();
  const i = MODULES.findIndex(m => m.id === ui.current);
  const d = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : -1;
  show(MODULES[(i + d + MODULES.length) % MODULES.length].id, true);
});

/* ---- actions inside modules ----------------------------------------------------------------------- */
async function selectLink(id) {
  ui.link = id;
  const res = await api.getLink(ui.caseId, id);
  if (!res.ok) return;
  const mod = await api.getModule(ui.caseId, "holders");
  document.getElementById("graph-wrap").innerHTML = graphSVG(mod.data, id);
  document.getElementById("why").outerHTML = whyPanel(res.data, res.meta.route);
  document.querySelectorAll("#edge-list button").forEach(b => b.setAttribute("aria-pressed", b.dataset.link === id));
}

main.addEventListener("click", async e => {
  const link = e.target.closest("[data-link]");
  if (link) { selectLink(link.dataset.link); return; }
  const unwatch = e.target.closest("[data-unwatch]");
  if (unwatch) {
    unwatch.disabled = true;
    const res = await api.deleteWatch(unwatch.dataset.unwatch);
    ui.watchCtx = { ...ui.watchCtx, error: res.ok ? "" : res.error.message };
    syncWatchButton(); show("watchlists");
    return;
  }
  switch (e.target.id) {
    case "alerts-seen": await api.markAlertsSeen(); show("watchlists"); break;
    case "snap-btn": {
      e.target.disabled = true; e.target.textContent = "Saving…";
      const res = await api.takeSnapshot(ui.caseId);
      ui.casesCtx = { ...ui.casesCtx, compare: res.data.id, error: "" };
      show("cases"); break;
    }
    case "share-btn": {
      const res = await api.getShare(ui.caseId);
      ui.casesCtx = { ...ui.casesCtx, share: res.data };
      show("cases"); break;
    }
    case "share-close": ui.casesCtx = { ...ui.casesCtx, share: null }; show("cases"); break;
    case "copy-btn": copyFrom(e.target, document.getElementById("share-link")); break;
  }
});

main.addEventListener("change", e => {
  if (e.target.id === "snap-pick") { ui.casesCtx = { ...ui.casesCtx, compare: e.target.value }; show("cases"); }
  if (e.target.id === "watch-kind") {
    ui.watchCtx = { ...ui.watchCtx, kind: e.target.value, draftTarget: document.getElementById("watch-target").value, error: "" };
    show("watchlists");
  }
});

main.addEventListener("submit", async e => {
  e.preventDefault();
  if (e.target.id === "note-form") {
    const text = document.getElementById("note-text").value;
    const res = await api.addNote(ui.caseId, text);
    ui.casesCtx = { ...ui.casesCtx, error: res.ok ? "" : res.error.message, draftNote: res.ok ? "" : text };
    show("cases");
  }
  if (e.target.id === "watch-form") {
    const target = document.getElementById("watch-target").value;
    const res = await api.createWatch({ kind: document.getElementById("watch-kind").value, target,
      rule: document.getElementById("watch-rule").value });
    ui.watchCtx = { ...ui.watchCtx, error: res.ok ? "" : res.error.message, draftTarget: res.ok ? "" : target };
    syncWatchButton(); show("watchlists");
  }
});

main.addEventListener("keydown", e => {
  if ((e.key === "Enter" || e.key === " ") && e.target.matches(".hit[data-link]")) { e.preventDefault(); selectLink(e.target.dataset.link); }
});

/* ---- app bar: watch the token ---------------------------------------------------------------------- */
const watchBtn = document.getElementById("watch-btn");

async function syncWatchButton() {
  const res = await api.listWatches();
  const watching = res.data.some(w => w.kind === "token" && w.target === "$GRAIN");
  watchBtn.dataset.on = watching ? "1" : "0";
  watchBtn.textContent = watching ? "[x] Watching" : "[+] Watch token";
}

watchBtn.addEventListener("click", async () => {
  const res = await api.listWatches();
  const mine = res.data.filter(w => w.kind === "token" && w.target === "$GRAIN");
  if (mine.length) await Promise.all(mine.map(w => api.deleteWatch(w.id)));
  else await api.createWatch({ kind: "token", target: "$GRAIN", rule: WATCH_RULES.token[0] });
  await syncWatchButton();
  if (ui.current === "watchlists") show("watchlists");
});

/* ---- landing: module table and the hero form -------------------------------------------------------- */
document.querySelector("#module-table tbody").innerHTML = MODULES.map((m, i) =>
  `<tr class="go" data-mod="${m.id}" tabindex="0"><td>0${i + 1}</td><td>${m.name}</td><td>${m.answers}</td><td>${m.count}</td></tr>`).join("");
document.getElementById("module-table").addEventListener("click", e => {
  const row = e.target.closest("tr[data-mod]"); if (!row) return;
  show(row.dataset.mod); document.getElementById("demo").scrollIntoView();
});
document.getElementById("module-table").addEventListener("keydown", e => {
  const row = e.target.closest("tr[data-mod]");
  if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); show(row.dataset.mod); document.getElementById("demo").scrollIntoView(); }
});

document.getElementById("ca-form").addEventListener("submit", async e => {
  e.preventDefault();
  const err = document.getElementById("ca-error");
  const btn = e.target.querySelector("button[type=submit]");
  btn.disabled = true; btn.textContent = "Starting…";
  const res = await api.createCase(document.getElementById("ca").value);
  btn.disabled = false; btn.textContent = "Investigate";
  if (!res.ok) { err.textContent = res.error.message; err.hidden = false; return; }
  err.hidden = true;
  document.getElementById("app-ca").textContent = res.data.demo ? `${res.data.mint}  ·  demo builds case 0142 for any valid mint` : res.data.mint;
  document.getElementById("app-status").textContent = "Building the case · modules open as they finish";
  show("overview");
  document.getElementById("demo").scrollIntoView();
});

/* ---- boot: reopen the cached demo case, then the module from #hash or the last one viewed ------------ */
(async function boot() {
  const res = await api.getCase(ui.caseId);
  ui.statuses = res.data.modules;
  paintStatuses();
  syncWatchButton();
  const fromHash = location.hash.slice(1);
  let initial = "overview";
  if (VIEWS[fromHash]) initial = fromHash;
  else { try { initial = localStorage.getItem("tl-mod") || "overview"; } catch (e) { initial = "overview"; } }
  if (!VIEWS[initial]) initial = "overview";
  await show(initial);
  if (VIEWS[fromHash]) document.getElementById("demo").scrollIntoView();
})();
