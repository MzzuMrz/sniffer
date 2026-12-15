/* ======================================================================
   HTTP client for the Sniffer API. A drop-in replacement for
   web/js/mock-api.js: it defines the same global `api`, with the same
   methods, the same signatures and the same envelope, but every call goes
   to the real API with fetch().

   To use it, load this file instead of js/mock-api.js (data.js stays: the
   views still read MODULES, LEVELS and WATCH_RULES from it).

   Where the API lives, in this order:
     1. window.THREADLINE_API_BASE, if set before this script loads;
     2. otherwise the page's own host on port 8787.
   Use the same host name for the page and the API (both localhost, or both
   127.0.0.1): the session cookie only travels within the same site.

   Demo faults: open the page with ?demo-fault=security=failed,deployer=timeout
   and every createCase sends that list in the x-demo-fault header.

   Build status: onStatus(fn) listens to GET /cases/{id}/events (Server-Sent
   Events) for the case being built, and falls back to polling GET /cases/{id}
   every 2 s when the stream is not available or drops.

   A network failure never throws: it answers
     { ok: false, data: null, error: { code: "network", message }, meta: { route } }
   ====================================================================== */
// oxlint-disable-next-line no-unused-vars -- `api` is the global the page's other scripts call.
const api = (() => {
  const DEMO_CASE = "0142";
  const POLL_MS = 2000;
  const TERMINAL = ["ready", "partial", "failed"];

  const BASE = (() => {
    const configured = typeof globalThis.THREADLINE_API_BASE === "string" ? globalThis.THREADLINE_API_BASE : null;
    if (configured !== null) return configured.replace(/\/+$/, "");
    const here = typeof location === "object" && location ? location : null;
    if (here && /^https?:$/.test(here.protocol)) return `${here.protocol}//${here.hostname}:8787`;
    return "http://127.0.0.1:8787";
  })();

  const DEMO_FAULT = (() => {
    try {
      return typeof location === "object" && location ? new URLSearchParams(location.search).get("demo-fault") : null;
    } catch {
      return null;
    }
  })();

  const listeners = new Set();
  let following = null;

  const networkError = (route, detail) => ({
    ok: false,
    data: null,
    error: { code: "network", message: `Could not reach the Sniffer API (${detail}). Check your connection and try again.` },
    meta: { route },
  });

  const isEnvelope = value => typeof value === "object" && value !== null && typeof value.ok === "boolean" && "meta" in value;

  /*
   * CSRF (backend hardening B11): every write carries the session's token in x-csrf-token. The API
   * sends it in the x-csrf-token header of its answers; before the first write, GET /auth/me opens
   * the session and hands it over.
   */
  let csrf = null;
  const remember = response => {
    const token = response && response.headers ? response.headers.get("x-csrf-token") : null;
    if (token) csrf = token;
  };
  async function ensureCsrf() {
    if (csrf !== null) return;
    try {
      remember(await fetch(`${BASE}/auth/me`, { method: "GET", credentials: "include", headers: { accept: "application/json" } }));
    } catch {
      /* The write will answer for itself. */
    }
  }

  /**
   * One call: the envelope the API answered, or a network error. Never throws. A write refused for
   * its token (a new session after a logout or an expiry) is retried once with a fresh one.
   */
  async function request(method, path, routePath, body, headers) {
    const answer = await requestOnce(method, path, routePath, body, headers);
    if (answer && answer.ok === false && answer.error && answer.error.code === "csrf_invalid") {
      csrf = null;
      return requestOnce(method, path, routePath, body, headers);
    }
    return answer;
  }

  async function requestOnce(method, path, routePath, body, headers, waitForRateLimit = false) {
    const route = `${method} ${routePath}`;
    try {
      const writes = method === "POST" || method === "DELETE";
      if (writes) await ensureCsrf();
      const init = { method, credentials: "include", headers: { accept: "application/json", ...headers } };
      if (writes && csrf !== null) init.headers["x-csrf-token"] = csrf;
      if (body !== undefined) {
        init.headers["content-type"] = "application/json";
        init.body = JSON.stringify(body);
      }
      const response = await fetch(BASE + path, init);
      remember(response);
      const wait = Number(response.headers.get("retry-after"));
      if (waitForRateLimit && response.status === 429 && wait > 0 && wait <= 60) {
        await new Promise(resolve => setTimeout(resolve, wait * 1000));
        return requestOnce(method, path, routePath, body, headers);
      }
      let parsed = null;
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }
      return isEnvelope(parsed) ? parsed : networkError(route, `HTTP ${response.status}`);
    } catch (e) {
      return networkError(route, e && e.message ? e.message : "request failed");
    }
  }

  const enc = value => encodeURIComponent(String(value));

  /* ---- build status ------------------------------------------------------------------------------ */

  const isDone = modules => Object.values(modules).every(status => TERMINAL.includes(status));

  function emit(state, event) {
    if (state.stopped || !event || !event.modules) return;
    const key = JSON.stringify(event.modules);
    if (key === state.last) return;
    state.last = key;
    listeners.forEach(fn => fn({ case_id: event.case_id, modules: event.modules }));
    if (isDone(event.modules)) stop(state);
  }

  function stop(state) {
    state.stopped = true;
    if (state.source) state.source.close();
    if (state.timer) clearTimeout(state.timer);
    if (following === state) following = null;
  }

  function poll(state) {
    if (state.stopped) return;
    request("GET", `/cases/${enc(state.caseId)}`, `/cases/${state.caseId}`).then(res => {
      if (res.ok) emit(state, { case_id: res.data.id, modules: res.data.modules });
      if (!state.stopped) state.timer = setTimeout(() => poll(state), POLL_MS);
    });
  }

  /** Follows one case until every module is ready, partial or failed. */
  function follow(caseId) {
    if (following && following.caseId === caseId && !following.stopped) return;
    if (following) stop(following);
    const state = { caseId, last: "", stopped: false, source: null, timer: null };
    following = state;
    if (typeof EventSource !== "function") {
      poll(state);
      return;
    }
    const source = new EventSource(`${BASE}/cases/${enc(caseId)}/events`, { withCredentials: true });
    state.source = source;
    const read = e => {
      try {
        emit(state, JSON.parse(e.data));
      } catch {
        /* a malformed event is skipped; polling covers the next state */
      }
    };
    source.addEventListener("status", read);
    source.addEventListener("done", e => {
      read(e);
      stop(state);
    });
    source.onerror = () => {
      if (state.stopped) return;
      source.close();
      state.source = null;
      poll(state);
    };
  }

  const followIfBuilding = res => {
    if (res.ok && res.data && res.data.modules && !isDone(res.data.modules)) follow(res.data.case_id || res.data.id);
    return res;
  };

  return {
    /** Subscribe to build progress (SSE, polling as fallback).
     *  @param {(e: {case_id: string, modules: Object<string, string>}) => void} fn
     *  @returns {() => void} unsubscribe */
    onStatus(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },

    /** POST /cases — create or rebuild the case for a mint.
     *  @param {string} mint
     *  @param {{ evaluate?: boolean }} [options] */
    async createCase(mint, { evaluate = false } = {}) {
      const headers = DEMO_FAULT ? { "x-demo-fault": DEMO_FAULT } : {};
      const res = await request("POST", evaluate ? "/cases?evaluate=true" : "/cases", "/cases", { mint }, headers);
      if (res.ok) follow(res.data.case_id);
      return res;
    },

    /** POST /cases with `Cache-Control: no-cache` — read a case's sources again (live mode, a signed-in
     *  wallet; C30). `data.refresh` says whether it was queued, or skipped and from when it can be asked.
     *  @param {string} mint */
    async rebuildCase(mint) {
      const res = await request("POST", "/cases", "/cases", { mint }, { "cache-control": "no-cache" });
      if (res.ok) follow(res.data.case_id);
      return res;
    },

    /** GET /cases/{id} — case summary and status per module. */
    async getCase(id, options = {}) {
      const path = `/cases/${enc(id)}${options.buildId ? `?build_id=${enc(options.buildId)}` : ""}`;
      const res = await request("GET", path, `/cases/${id}`);
      return options.buildId ? res : followIfBuilding(res);
    },

    /** GET /cases/{id}/modules/{module} — one module's payload. */
    getModule(id, mod, options = {}) {
      return request("GET", `/cases/${enc(id)}/modules/${enc(mod)}${options.buildId ? `?build_id=${enc(options.buildId)}` : ""}`, `/cases/${id}/modules/${mod}`);
    },

    /** GET /cases/{id}/links/{link_id} — a link with its reason, caveat and transactions. */
    getLink(id, linkId) {
      return request("GET", `/cases/${enc(id)}/links/${enc(linkId)}`, `/cases/${id}/links/${linkId}`);
    },

    /** GET /cases/{id}/evidence/{evidence_id} — the citable detail of one piece of evidence. */
    getEvidence(id, evId, options = {}) {
      const path = `/cases/${enc(id)}/evidence/${enc(evId)}${options.buildId ? `?build_id=${enc(options.buildId)}` : ""}`;
      const route = `/cases/${id}/evidence/${evId}`;
      return requestOnce("GET", path, route, undefined, undefined, options.waitForRateLimit);
    },

    /** GET /cases/{id}/notes — private notes. */
    listNotes(id) {
      return request("GET", `/cases/${enc(id)}/notes`, `/cases/${id}/notes`);
    },

    /** POST /cases/{id}/notes — add a private note. */
    addNote(id, text) {
      return request("POST", `/cases/${enc(id)}/notes`, `/cases/${id}/notes`, { text });
    },

    /** GET /cases/{id}/snapshots */
    listSnapshots(id) {
      return request("GET", `/cases/${enc(id)}/snapshots`, `/cases/${id}/snapshots`);
    },

    /** POST /cases/{id}/snapshots — freeze the case's current values. */
    takeSnapshot(id) {
      return request("POST", `/cases/${enc(id)}/snapshots`, `/cases/${id}/snapshots`, {});
    },

    /** GET /cases/{id}/signals — the case in short: what looks off, fine or unchecked (C26). */
    getSignals(id, options = {}) {
      return request("GET", `/cases/${enc(id)}/signals${options.buildId ? `?build_id=${enc(options.buildId)}` : ""}`, `/cases/${id}/signals`);
    },

    /** GET /cases/{id}/share — findings, gaps, sources and read dates. Never notes. */
    getShare(id) {
      return request("GET", `/cases/${enc(id)}/share`, `/cases/${id}/share`);
    },

    /** GET /watches */
    listWatches() {
      return request("GET", "/watches", "/watches");
    },

    /** POST /watches — { kind, target, rule } */
    createWatch({ kind, target, rule }) {
      return request("POST", "/watches", "/watches", { kind, target, rule });
    },

    /** DELETE /watches/{id} */
    deleteWatch(watchId) {
      return request("DELETE", `/watches/${enc(watchId)}`, `/watches/${watchId}`);
    },

    /** GET /alerts (newest first) */
    listAlerts() {
      return request("GET", "/alerts", "/alerts");
    },

    /** POST /alerts/seen */
    markAlertsSeen() {
      return request("POST", "/alerts/seen", "/alerts/seen", {});
    },

    /* ---- only in the real API: wallet sign-in and the free-week queue (C20, C21) ---------------- */

    /** POST /auth/nonce — the message a wallet signs to sign in (signMessage, never a transaction). */
    authNonce(wallet) {
      return request("POST", "/auth/nonce", "/auth/nonce", { wallet });
    },

    /** POST /auth/verify — { wallet, message, signature (base58) }; the answer opens a new session and carries its CSRF token. */
    authVerify({ wallet, message, signature }) {
      return request("POST", "/auth/verify", "/auth/verify", { wallet, message, signature });
    },

    /** GET /auth/me — { wallet, free_analysis_used, admin?, eligible? }; wallet is null when nobody signed in. */
    getMe() {
      return request("GET", "/auth/me", "/auth/me");
    },

    /** POST /auth/logout */
    async logout() {
      const res = await request("POST", "/auth/logout", "/auth/logout", {});
      csrf = null;
      return res;
    },

    /** GET /queue — the free week as numbers. */
    getQueue() {
      return request("GET", "/queue", "/queue");
    },

    /* ---- only in the real API: what anyone can open, and the anonymous funnel (C31, C32) -------- */

    /** GET /recent-cases — cases anyone can open, newest first (finished public builds).
     *  @param {number} [limit] 1 to 50; 20 when left out
     *  @param {{ mint?: string }} [options] */
    listRecentCases(limit, { mint } = {}) {
      const query = new URLSearchParams();
      if (limit !== undefined) query.set("limit", String(limit));
      if (mint !== undefined) query.set("mint", mint);
      return request("GET", query.size ? `/recent-cases?${query}` : "/recent-cases", "/recent-cases");
    },

    /* ---- the launch survival study (C34, ADR 0038): public reads, no cookie ------------------- */

    /** GET /launch-survival — the study's latest picture, or the latest of a day.
     *  @param {string} [at] a day as YYYY-MM-DD */
    getLaunchSurvival(at) {
      const query = at === undefined ? "" : `?at=${enc(at)}`;
      return request("GET", `/launch-survival${query}`, "/launch-survival");
    },

    /** GET /launch-survival/tokens — the followed tokens behind a figure, newest first.
     *  @param {{ launchpad?: string, outcome?: "d1" | "d7" | "d30" | "faded7", deployers?: "0" | "1-9" | "10+", cursor?: string, limit?: number }} [filter] */
    listStudyTokens(filter) {
      const parts = Object.entries(filter || {})
        .filter(([, value]) => value !== undefined && value !== null && value !== "")
        .map(([key, value]) => `${enc(key)}=${enc(String(value))}`);
      return request("GET", `/launch-survival/tokens${parts.length === 0 ? "" : `?${parts.join("&")}`}`, "/launch-survival/tokens");
    },

    /** POST /whitelist — join the whitelist with an email and a Solana wallet (C40, ADR 0044).
     *  Answers { joined: true } whether the wallet was added now or was already on the list.
     *  @param {{ email: string, wallet: string }} body */
    joinWhitelist({ email, wallet }) {
      return request("POST", "/whitelist", "/whitelist", { email, wallet });
    },

    /** POST /events — anonymous funnel events of one page load (ADR 0030): no session, no cookie.
     *  With `beacon` (the page is going away) it uses navigator.sendBeacon, which survives the unload.
     *  Never throws: a failure answers the usual network envelope.
     *  @param {{ visit: string, mode: "demo" | "live", events: { name: string, props?: Object }[] }} body
     *  @param {{ beacon?: boolean }} [options] */
    async recordEvents(body, options) {
      const route = "POST /events";
      const nav = typeof navigator === "object" && navigator ? navigator : null;
      if (options && options.beacon && nav && typeof nav.sendBeacon === "function") {
        const queued = nav.sendBeacon(`${BASE}/events`, new Blob([JSON.stringify(body)], { type: "text/plain" }));
        return queued
          ? { ok: true, data: { accepted: body.events.length }, error: null, meta: { route } }
          : networkError(route, "the browser did not queue the events");
      }
      try {
        const response = await fetch(`${BASE}/events`, {
          method: "POST",
          credentials: "omit",
          keepalive: true,
          headers: { accept: "application/json", "content-type": "application/json" },
          body: JSON.stringify(body),
        });
        const parsed = await response.json().catch(() => null);
        return isEnvelope(parsed) ? parsed : networkError(route, `HTTP ${response.status}`);
      } catch (error) {
        return networkError(route, error instanceof Error ? error.message : String(error));
      }
    },

    DEMO_CASE,
  };
})();
