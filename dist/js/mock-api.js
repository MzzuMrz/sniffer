/* ======================================================================
   Mock API. Implements the contract in the PRD ("Contrato de API") in the
   browser, with simulated latency, so the frontend never reads fixtures
   directly. To go live, replace each method body with a fetch() to the same
   route; the envelope and the payload shapes stay the same.

   Envelope (every call):
     { ok: true,  data: <payload>, error: null, meta: { read_at, sources, route } }
     { ok: false, data: null, error: { code, message }, meta: { route } }

   Module status: queued -> building -> ready | partial | failed.
   A module that could not finish answers `partial` with its gaps; it never
   fails the whole case.
   ====================================================================== */
const api = (() => {
  const DEMO_CASE = "0142";
  const BUILD_MS = { overview: 700, security: 1100, holders: 2000, deployer: 1600, funding: 2600,
    social: 3100, summary: 3700, watchlists: 500, cases: 400 };
  const CACHED_READ = "2026-10-19T14:22:00Z";
  const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

  let cases = {};
  let notes = SEED.notes.slice();
  let snapshots = SEED.snapshots.slice();
  let watches = SEED.watches.slice();
  let alerts = SEED.alerts.slice();
  const listeners = new Set();
  let nextId = 1;

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const ok = (route, data, sources = [], readAt = new Date().toISOString()) =>
    ({ ok: true, data, error: null, meta: { read_at: readAt, sources, route } });
  const fail = (route, code, message) => ({ ok: false, data: null, error: { code, message }, meta: { route } });
  const statusOf = id => Object.fromEntries(MODULES.map(m => [m.id, cases[id].modules[m.id]]));
  const emit = id => listeners.forEach(fn => fn({ case_id: id, modules: statusOf(id) }));

  function setModule(id, mod, status) {
    const c = cases[id];
    cases = { ...cases, [id]: { ...c, modules: { ...c.modules, [mod]: status } } };
    emit(id);
  }

  /* The demo case starts already built, as a reopened case served from cache. */
  cases[DEMO_CASE] = {
    id: DEMO_CASE, mint: A.mint, opened_at: "2026-03-14T10:30:00Z", read_at: CACHED_READ, demo_input: A.mint,
    modules: Object.fromEntries(MODULES.map(m => [m.id, FIXTURE[m.id].partial ? "partial" : "ready"]))
  };

  return {
    /** Subscribe to build progress (the real API would push this over SSE).
     *  @param {(e: {case_id: string, modules: Object<string, string>}) => void} fn
     *  @returns {() => void} unsubscribe */
    onStatus(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** POST /cases — create or rebuild the case for a mint. Any valid mint opens demo case 0142.
     *  @param {string} mint
     *  @returns {Promise<object>} envelope with { case_id, mint, modules } */
    async createCase(mint) {
      const route = "POST /cases";
      await wait(250);
      const value = String(mint || "").trim();
      if (!BASE58.test(value)) {
        return fail(route, "invalid_mint", "That is not a Solana address: use base58, 32 to 44 characters, no 0, O, I or l.");
      }
      const id = DEMO_CASE;
      cases = { ...cases, [id]: { ...cases[id], demo_input: value, read_at: new Date().toISOString(),
        modules: Object.fromEntries(MODULES.map(m => [m.id, "queued"])) } };
      emit(id);
      MODULES.forEach(m => {
        setTimeout(() => setModule(id, m.id, "building"), 120 + BUILD_MS[m.id] * 0.35);
        setTimeout(() => setModule(id, m.id, FIXTURE[m.id].partial ? "partial" : "ready"), 120 + BUILD_MS[m.id]);
      });
      return ok(route, { case_id: id, mint: value, demo: value !== A.mint, modules: statusOf(id) });
    },

    /** GET /cases/{id} — case summary and status per module.
     *  @param {string} id */
    async getCase(id) {
      const route = `GET /cases/${id}`;
      await wait(80);
      const c = cases[id];
      if (!c) return fail(route, "not_found", `No case ${id}.`);
      return ok(route, { id: c.id, mint: c.mint, input: c.demo_input, opened_at: c.opened_at, modules: statusOf(id) }, [], c.read_at);
    },

    /** GET /cases/{id}/modules/{module} — one module's payload, with findings, gaps and evidence ids.
     *  @param {string} id
     *  @param {string} mod */
    async getModule(id, mod) {
      const route = `GET /cases/${id}/modules/${mod}`;
      await wait(120);
      const c = cases[id];
      if (!c || !FIXTURE[mod]) return fail(route, "not_found", `No module ${mod} in case ${id}.`);
      const status = c.modules[mod];
      if (status !== "ready" && status !== "partial") return fail(route, "module_building", `Module ${mod} is ${status}.`);
      const { sources, ...payload } = FIXTURE[mod];
      return ok(route, { module: mod, status, ...payload }, sources, c.read_at);
    },

    /** GET /cases/{id}/links/{link_id} — a link with its reason, caveat and transactions. */
    async getLink(id, linkId) {
      const route = `GET /cases/${id}/links/${linkId}`;
      await wait(90);
      const link = FIXTURE.holders.links.find(l => l.id === linkId);
      return link ? ok(route, link, ["indexer"], cases[id].read_at) : fail(route, "not_found", `No link ${linkId}.`);
    },

    /** GET /cases/{id}/evidence/{evidence_id} — the citable detail of one piece of evidence. */
    async getEvidence(id, evId) {
      const route = `GET /cases/${id}/evidence/${evId}`;
      await wait(90);
      const e = EVIDENCE[evId];
      if (!e) return fail(route, "not_found", `No evidence ${evId}.`);
      const citedIn = MODULES.filter(m => JSON.stringify(FIXTURE[m.id]).includes(`"${evId}"`)).map(m => m.name);
      return ok(route, { id: evId, ...e, cited_in: citedIn }, [e.kind === "tx" ? "solana-rpc" : "archive"], cases[id].read_at);
    },

    /** GET /cases/{id}/notes and POST /cases/{id}/notes — private notes. Text is stored as typed. */
    async listNotes(id) {
      await wait(80);
      return ok(`GET /cases/${id}/notes`, notes.slice());
    },
    async addNote(id, text) {
      const route = `POST /cases/${id}/notes`;
      await wait(200);
      const value = String(text || "").trim();
      if (!value) return fail(route, "empty_note", "Write something before saving the note.");
      if (value.length > 1000) return fail(route, "note_too_long", "Notes are capped at 1,000 characters.");
      const note = { at: new Date().toISOString().slice(0, 16).replace("T", " "), text: value, ev: [] };
      notes = [...notes, note];
      return ok(route, note);
    },

    /** GET and POST /cases/{id}/snapshots — freeze the case's current values to compare later. */
    async listSnapshots(id) {
      await wait(80);
      return ok(`GET /cases/${id}/snapshots`, snapshots.slice());
    },
    async takeSnapshot(id) {
      const route = `POST /cases/${id}/snapshots`;
      await wait(300);
      const snap = { id: `snap-${snapshots.length + 1}`, at: new Date().toISOString().slice(0, 16).replace("T", " "),
        by: "you", values: { ...FIXTURE.cases.live } };
      snapshots = [...snapshots, snap];
      return ok(route, snap);
    },

    /** GET /cases/{id}/share — what people with the link see: findings, gaps, sources, read dates. Never notes. */
    async getShare(id) {
      const route = `GET /cases/${id}/share`;
      await wait(150);
      const c = cases[id];
      const sources = [...new Set(MODULES.flatMap(m => FIXTURE[m.id].sources || []))];
      return ok(route, { case_id: id, link: `threadline.example/case/${id}?view=findings`, blocks: FIXTURE.summary.blocks,
        gaps: FIXTURE.summary.gaps, sources }, sources, c.read_at);
    },

    /** GET, POST, DELETE /watches — watch rules for a token, a wallet or an account. */
    async listWatches() {
      await wait(80);
      return ok("GET /watches", watches.slice());
    },
    async createWatch({ kind, target, rule }) {
      const route = "POST /watches";
      await wait(200);
      const t = String(target || "").trim();
      if (!WATCH_RULES[kind]) return fail(route, "bad_kind", "Choose a token, a wallet or an account.");
      if (!t) return fail(route, "empty_target", "Name what to watch: a $TICKER, an address or an @account.");
      if (!WATCH_RULES[kind].includes(rule)) return fail(route, "bad_rule", "Pick one of the rules offered for this kind.");
      if (watches.some(w => w.target === t && w.rule.includes(rule))) return fail(route, "duplicate", `${t} already has that rule.`);
      const watch = { id: `w${Date.now()}-${nextId++}`, kind, target: t, rule };
      watches = [...watches, watch];
      return ok(route, watch);
    },
    async deleteWatch(watchId) {
      const route = `DELETE /watches/${watchId}`;
      await wait(150);
      if (!watches.some(w => w.id === watchId)) return fail(route, "not_found", "That watch is already gone.");
      watches = watches.filter(w => w.id !== watchId);
      return ok(route, { id: watchId });
    },

    /** GET /alerts (newest first) and POST /alerts/seen. */
    async listAlerts() {
      await wait(80);
      return ok("GET /alerts", alerts.slice());
    },
    async markAlertsSeen() {
      await wait(120);
      alerts = alerts.map(a => ({ ...a, seen: true }));
      return ok("POST /alerts/seen", { unseen: 0 });
    },

    DEMO_CASE
  };
})();
