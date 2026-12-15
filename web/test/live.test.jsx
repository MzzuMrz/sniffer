/* The page against a real API: a case other than 0142, evidence read through the API, a view that
   breaks, a case that does not exist, and the wallet. The API here is the mock's data behind the real
   API's shape (case ids from createCase, auth methods), so every call can be checked. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const state = vi.hoisted(() => ({ calls: [], breakModule: null, requireWallet: false, signedIn: false, admin: false, listeners: [], newCase: null,
  eligible: true, freeUsed: false, rebuild: null, createErrors: [], signals: null, moduleReadAt: {}, caseUnreadable: "", whitelist: [], whitelistError: null }));
const NEW_CASE = "abc123def456";
const ARCHIVED_BUILD = "60a0630d-7253-4f6d-aded-7c25e99d9c0e";
const REAL_MINT = "9XUCwCAVQVrZvSH2pRZQ1FbjU9kKJSgNv4XHBePEpump";
const WALLET = "FQbvcke7yA7NKitW4eUHBmNGR2RHiU7jVsEHJakq5Lzo";
const SIGNATURE = "4kTq9hZa".repeat(11);

vi.mock("../src/contract.js", async importOriginal => {
  const real = await importOriginal();
  const mock = real.api;
  const DEMO = mock.DEMO_CASE;
  const all = status => Object.fromEntries(real.MODULES.map(m => [m.id, status]));
  const log = (...call) => state.calls.push(call.join(" "));
  const api = {
    DEMO_CASE: DEMO,
    onStatus: fn => { state.listeners.push(fn); return () => {}; },
    async getCase(id) {
      log("getCase", id);
      if (id === "nope") return { ok: false, data: null, error: { code: "not_found", message: "No case nope." }, meta: { route: "GET /cases/nope" } };
      if (state.caseUnreadable) return { ok: false, data: null, error: { code: "unavailable", message: state.caseUnreadable }, meta: { route: `GET /cases/${id}` } };
      const res = await mock.getCase(DEMO);
      if (id !== DEMO && state.newCase) return { ...res, data: { ...res.data, id, mint: REAL_MINT, modules: state.newCase.modules, queue: state.newCase.queue } };
      return id === DEMO ? res : { ...res, data: { ...res.data, id, mint: REAL_MINT, modules: all("ready") } };
    },
    async getModule(id, m) {
      log("getModule", id, m);
      const res = await mock.getModule(DEMO, m);
      if (state.breakModule === m) return { ...res, data: { ...res.data, checks: null, timeline: null, links: null } };
      if (state.moduleReadAt[m]) return { ...res, meta: { ...res.meta, read_at: state.moduleReadAt[m] } };
      return res;
    },
    getLink: (id, l) => { log("getLink", id, l); return mock.getLink(DEMO, l); },
    getEvidence: async (id, ev) => {
      log("getEvidence", id, ev);
      return { ok: true, data: { id: ev, kind: "tx", at: "2026-11-13 10:00", text: `read from the API: ${ev}`, ref: "sig", cited_in: [], signatures: [SIGNATURE] }, error: null,
        meta: { read_at: "2026-11-13T10:00:00Z", sources: ["solana-rpc"], route: `GET /cases/${id}/evidence/${ev}` } };
    },
    async createCase(mint) {
      log("createCase", mint);
      const failure = state.createErrors.shift();
      if (failure) return { ok: false, data: null, error: failure, meta: { route: "POST /cases" } };
      if (state.requireWallet && !state.signedIn) {
        return { ok: false, data: null, error: { code: "unauthenticated", message: "Connect a wallet to analyze a new token." }, meta: { route: "POST /cases" } };
      }
      if (state.newCase) return { ok: true, data: { case_id: NEW_CASE, mint, demo: false, modules: state.newCase.modules, queue: state.newCase.queue }, error: null, meta: { route: "POST /cases" } };
      return { ok: true, data: { case_id: NEW_CASE, mint, demo: false, modules: all("ready") }, error: null, meta: { route: "POST /cases" } };
    },
    listNotes: () => mock.listNotes(DEMO),
    addNote: (id, text) => mock.addNote(DEMO, text),
    listSnapshots: () => mock.listSnapshots(DEMO),
    takeSnapshot: () => mock.takeSnapshot(DEMO),
    getShare: () => mock.getShare(DEMO),
    listWatches: () => mock.listWatches(),
    createWatch: w => mock.createWatch(w),
    deleteWatch: id => mock.deleteWatch(id),
    listAlerts: () => mock.listAlerts(),
    markAlertsSeen: () => mock.markAlertsSeen(),
    authNonce: async wallet => ({ ok: true, data: { message: `localhost wants you to sign in with your Solana account:\n${wallet}\n\nNonce: 00` }, error: null, meta: { route: "POST /auth/nonce" } }),
    authVerify: async ({ wallet, signature }) => {
      log("authVerify", wallet, signature.length > 40 ? "signed" : "unsigned");
      state.signedIn = true;
      return { ok: true, data: { wallet, free_analysis_used: state.freeUsed, ...(state.admin ? { admin: true } : {}), eligible: state.eligible }, error: null, meta: { route: "POST /auth/verify" } };
    },
    joinWhitelist: async ({ email, wallet }) => {
      log("joinWhitelist", email, wallet);
      if (state.whitelistError) return { ok: false, data: null, error: state.whitelistError, meta: { route: "POST /whitelist" } };
      state.whitelist.push({ email, wallet });
      return { ok: true, data: { joined: true }, error: null, meta: { read_at: "2026-12-15T19:00:00Z", sources: [], route: "POST /whitelist" } };
    },
    getMe: async () => {
      log("getMe");
      return { ok: true, data: { wallet: state.signedIn ? WALLET : null, free_analysis_used: state.signedIn && state.freeUsed, ...(state.signedIn ? { eligible: state.eligible } : {}) }, error: null, meta: { route: "GET /auth/me" } };
    },
    async listRecentCases(limit, { mint } = {}) {
      log("listRecentCases", limit, mint);
      const archived = { case_id: NEW_CASE, mint: REAL_MINT, name: "Verified by Sniffer", symbol: "BARCORE", read_at: "2026-11-17T10:00:00Z", status: "partial" };
      const data = mint === undefined ? [archived] : mint === REAL_MINT ? [{ ...archived, build_id: ARCHIVED_BUILD }] : [];
      return { ok: true, data, error: null, meta: { read_at: "2026-11-17T10:00:00Z", sources: [], route: "GET /recent-cases" } };
    },
    getQueue: async () => ({ ok: true, data: { free_total: 100, free_used: 37, free_left: 63, closes_at: null, open: true, waiting: 0, building: 0, concurrency: 5 }, error: null, meta: { route: "GET /queue" } }),
    async getSignals(id) {
      log("getSignals", id);
      if (!state.signals) return { ok: false, data: null, error: { code: "not_found", message: "No signals." }, meta: { route: `GET /cases/${id}/signals` } };
      return { ok: true, data: state.signals, error: null, meta: { read_at: "2026-11-17T10:00:00Z", sources: ["derived"], route: `GET /cases/${id}/signals` } };
    },
    async rebuildCase(mint) {
      log("rebuildCase", mint);
      if (!state.signedIn) return { ok: false, data: null, error: { code: "unauthenticated", message: "Sign in with your wallet to rebuild a case with fresh data." }, meta: { route: "POST /cases" } };
      return { ok: true, data: { case_id: NEW_CASE, mint, demo: false, modules: all("ready"), refresh: state.rebuild }, error: null, meta: { route: "POST /cases" } };
    },
    logout: async () => { state.signedIn = false; return { ok: true, data: { signed_out: true }, error: null, meta: { route: "POST /auth/logout" } }; },
  };
  return { ...real, api, LIVE: true };
});

const { default: App } = await import("../src/App.jsx");

const main = () => document.getElementById("app-main");
const node = id => document.getElementById(`node-${id}`);
const wallet = () => document.getElementById("wallet-bar");
const walletDialog = () => screen.getByRole("dialog", { name: "Connect wallet" });
/** Waits until the module was asked for under this case id and its payload has rendered. */
const opened = (caseId, module) =>
  waitFor(() => {
    expect(state.calls).toContain(`getModule ${caseId} ${module}`);
    /* The route stays out of sight, in data-route: the view rendered that module's payload. */
    expect(main()?.dataset.route).toBe(`GET /cases/0142/modules/${module}`);
  }, { timeout: 6000 });

/** Renders the page on case 0142 by its link: the harness serves the mock's data under that id. The home
    opens no case and offers no way into this one. */
function renderInside() {
  history.replaceState(null, "", "/?case=0142");
  render(<App />);
}

/** Opens the contract prompt from the stage's foot (the / command). */
function openPrompt() {
  fireEvent.click(document.getElementById("prompt-btn"));
  return document.getElementById("ca");
}

/** Asks for a case from the prompt. */
function investigate(mint) {
  fireEvent.change(openPrompt(), { target: { value: mint } });
  fireEvent.submit(document.getElementById("ca-form"));
}

/** What the prompt's sheet says the wallet may do (the line that left the wallet's pill). */
function allowance() {
  if (!document.getElementById("prompt-sheet")) openPrompt();
  return document.querySelector("#prompt-sheet .fine").textContent;
}

/** Closes the prompt (its sheet lies over the stage). */
const closePrompt = () => { if (document.getElementById("ca-form")) fireEvent.keyDown(document.getElementById("ca"), { key: "Escape" }); };

beforeEach(() => {
  state.calls.length = 0;
  state.breakModule = null;
  state.requireWallet = false;
  state.signedIn = false;
  state.admin = false;
  state.listeners.length = 0;
  state.newCase = null;
  state.eligible = true;
  state.freeUsed = false;
  state.rebuild = null;
  state.createErrors = [];
  state.signals = null;
  state.moduleReadAt = {};
  state.caseUnreadable = "";
  state.whitelist = [];
  state.whitelistError = null;
  localStorage.clear();
  history.replaceState(null, "", "/");
  delete globalThis.phantom;
});

describe("a case the API opened", () => {
  it("uses the case id POST /cases answered for every later call, and stops describing case 0142", async () => {
    state.signedIn = true;
    renderInside();
    await opened("0142", "summary");
    investigate(REAL_MINT);
    await opened(NEW_CASE, "summary");
    expect(location.search).toBe(`?case=${NEW_CASE}`);
    const meta = document.getElementById("case-meta").textContent;
    expect(meta).toContain(`Case ${NEW_CASE}`);
    expect(meta).not.toContain("0142");
    expect(meta).not.toContain("18 evidence items");
    expect(meta).toMatch(/· Live$/);
    expect(meta).not.toContain("Demo");
    /* A node's status is a glyph, never the fixture's counter. */
    expect(node("holders").querySelector(".glyph").dataset.status).toBe("ready");
    expect(node("holders").textContent).not.toContain("1 cluster");
    /* The new case's identity: its ticker and name, and its own mint. */
    await waitFor(() => expect(document.querySelector("#case-bar h1").textContent).toBe("$GRAIN Grain"));
    expect(document.getElementById("app-ca").textContent).toContain("9XUC…pump");
    fireEvent.click(node("cases"));
    await opened(NEW_CASE, "cases");
    expect(main().textContent).toContain(`Notes · case ${NEW_CASE}`);
  });

  it("opens the case named in the URL", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "summary");
    expect(state.calls).toContain(`getCase ${NEW_CASE}`);
    expect(location.hash).toBe("#summary");
    /* API routes are the contract's business, not the reader's: not shown in a real case, frame included. */
    expect(document.getElementById("app").textContent).not.toContain("GET /cases/");
    fireEvent.click(node("overview"));
    await opened(NEW_CASE, "overview");
    expect(document.getElementById("app").textContent).not.toContain("GET /cases/");
  });

  it("says when the case in the URL does not exist, with a way back", async () => {
    history.replaceState(null, "", "/?case=nope");
    render(<App />);
    await waitFor(() => expect(main().textContent).toContain("No case nope."));
    /* The module's region says it, under the same head, with the way to another token. */
    expect(document.getElementById("module-title").textContent).toBe("Case not available");
    expect(main().textContent).toContain("Press / to paste a contract");
    expect(document.getElementById("prompt-btn")).toBeTruthy();
    /* Nothing to watch or export in a case that does not exist, and it is not called live. */
    expect(document.getElementById("export-btn")).toBeNull();
    expect(document.getElementById("watch-btn")).toBeNull();
    expect(document.getElementById("case-meta").textContent).toBe("Case nope · Not available");
    expect(document.getElementById("motd-status").textContent).toBe("CASE nope NOT AVAILABLE · / ANALYZES ANOTHER");
    /* The way out is the home: the gate, which opens no case. */
    expect(within(main()).getByRole("link", { name: "Back to the start" }).getAttribute("href")).toBe("./");
  });

  it("a shared link (?case=…&view=findings) opens what people with the link see, past the gate", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}&view=findings`);
    render(<App />);
    await waitFor(() => expect(document.querySelector(".share-banner")?.textContent).toContain("This is what people with the link see"));
    expect(document.querySelector(".gate")).toBeNull();
    expect(node("cases").getAttribute("aria-current")).toBe("page");
    expect(document.getElementById("module-title").textContent).toBe("Saved investigations");
  });
});

describe("an analysis that could not start", () => {
  it("a failure that passes offers to try again, and trying again opens the case", async () => {
    state.signedIn = true;
    state.createErrors = [{ code: "chain_unavailable", message: "The chain could not be read right now to check this mint. Try again in a minute." }];
    renderInside();
    await opened("0142", "summary");
    investigate(REAL_MINT);
    await waitFor(() => expect(document.getElementById("ca-error").textContent).toContain("could not be read right now"));
    fireEvent.click(document.getElementById("ca-retry"));
    await opened(NEW_CASE, "summary");
    /* The prompt did its job and closed. */
    expect(document.getElementById("ca-form")).toBeNull();
  });

  it("the day's cap says when it resets and offers no retry that cannot work", async () => {
    state.signedIn = true;
    state.createErrors = [{ code: "daily_limit_reached", message: "Today's budget for reading the chain is spent. New analyses open again at 00:00 UTC (in about 5 h). Cases already analyzed still open for free." }];
    renderInside();
    await opened("0142", "summary");
    investigate(REAL_MINT);
    await waitFor(() => expect(document.getElementById("ca-error").textContent).toContain("00:00 UTC"));
    expect(document.getElementById("ca-retry")).toBeNull();
    expect(screen.queryByRole("dialog", { name: "Connect wallet" })).toBeNull();
  });
});

describe("live landing", () => {
  it("leaves the contract field empty, and an old link to case 0142 still says it is the demo", async () => {
    renderInside();
    await opened("0142", "summary");
    const input = openPrompt();
    expect(input.value).toBe("");
    expect(input.getAttribute("placeholder")).toContain("pump.fun");
    /* The case's meta line says it is the demo, once; no other label repeats it. */
    const meta = document.getElementById("case-meta").textContent;
    expect(meta).toBe("Case 0142 · Read 2026-10-19 14:22 UTC · Solana mainnet · Demo");
  });
});

describe("holder links", () => {
  it("show the evidence the API returns, with the link's level, not the fixture's", async () => {
    renderInside();
    await opened("0142", "summary");
    fireEvent.click(node("holders"));
    await opened("0142", "holders");
    await waitFor(() => expect(document.getElementById("why").textContent).toContain("read from the API: E-"));
    expect(state.calls.some(c => c.startsWith("getEvidence 0142 E-"))).toBe(true);
    const levels = [...document.querySelectorAll("#edge-list .st")].map(e => e.textContent);
    expect(levels).toContain("fact");
    expect(levels).toContain("weak");
    expect(levels).not.toContain("documented");
    expect(document.querySelector(".graph .edge.lvl-fact")).toBeTruthy();
  });
});

describe("failures", () => {
  it("a view that breaks shows a message; the other modules still open", async () => {
    state.breakModule = "security";
    vi.spyOn(console, "error").mockImplementation(() => {});
    renderInside();
    await opened("0142", "summary");
    fireEvent.click(node("security"));
    await waitFor(() => expect(main().textContent).toContain("This part could not be shown."));
    /* The frame stays: the region's head still names the module. */
    expect(document.getElementById("module-title").textContent).toBe("04. Token security");
    fireEvent.click(node("deployer"));
    await opened("0142", "deployer");
    expect(main().textContent).not.toContain("This part could not be shown.");
  });
});

describe("a module that failed", () => {
  const failedSecurity = () => {
    state.newCase = { modules: { ...Object.fromEntries(["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"].map(m => [m, "ready"])), security: "failed" } };
  };

  it("offers to read the case again, signs in when it must, and says when it can be read again (C30)", async () => {
    failedSecurity();
    state.rebuild = { state: "skipped", next_at: "2026-11-17T10:30:00Z" };
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    history.replaceState(null, "", `/?case=${NEW_CASE}#security`);
    render(<App />);
    await waitFor(() => expect(main().textContent).toContain("This module could not be read on this attempt"));
    /* A state of the module's region: the same head, the state in its meta line, the glyph in the index. */
    expect(document.getElementById("module-title").textContent).toBe("04. Token security");
    expect(document.getElementById("module-meta").textContent).toBe("failed");
    expect(node("security").querySelector(".glyph").dataset.status).toBe("failed");
    expect(document.getElementById("motd-status").textContent).toContain("1 FAILED");
    fireEvent.click(document.getElementById("rebuild-btn"));
    await waitFor(() => expect(document.getElementById("rebuild-note").textContent).toBe("This case was read a few minutes ago. It can be read again from 2026-11-17 10:30 UTC."));
    expect(state.calls.filter(c => c === `rebuildCase ${REAL_MINT}`)).toHaveLength(2);
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
  });

  it("a rebuild that is queued starts the build log again", async () => {
    failedSecurity();
    state.signedIn = true;
    state.rebuild = { state: "queued", next_at: null };
    history.replaceState(null, "", `/?case=${NEW_CASE}#security`);
    render(<App />);
    await waitFor(() => expect(document.getElementById("rebuild-btn")).toBeTruthy());
    fireEvent.click(document.getElementById("rebuild-btn"));
    await waitFor(() => expect(state.calls).toContain(`rebuildCase ${REAL_MINT}`));
    /* The log lives behind l, in a sheet over the stage. */
    fireEvent.keyDown(document.body, { key: "l" });
    await waitFor(() => expect(document.getElementById("build-entries").textContent).toContain(`Analysis requested for ${REAL_MINT.slice(0, 4)}`));
  });
});

describe("open gaps", () => {
  it("social lists what it could not verify, not only its partial gaps", async () => {
    renderInside();
    await opened("0142", "summary");
    fireEvent.click(node("social"));
    await opened("0142", "social");
    const labels = [...main().querySelectorAll(".label")].map(l => l.textContent);
    expect(labels).toContain("Still to check");
  });
});

describe("the wallet", () => {
  it("a new token asks for the wallet, signs a message and builds the case", async () => {
    state.requireWallet = true;
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    renderInside();
    await opened("0142", "summary");
    investigate(REAL_MINT);
    const dialog = await screen.findByRole("dialog", { name: "Connect wallet" });
    expect(dialog.textContent).toContain("Connect a wallet to use the mint evaluator.");
    expect(state.calls).not.toContain(`createCase ${REAL_MINT}`);
    fireEvent.click(within(dialog).getByRole("button", { name: "Connect wallet and continue" }));
    await opened(NEW_CASE, "summary");
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
    /* The wallet once, at the foot of the side column, apart from the index: the address and sign out,
       in plain sight. Not in the case bar, nor in its meta line. */
    expect(document.querySelectorAll("#wallet-bar")).toHaveLength(1);
    expect(document.getElementById("wallet-header")).toBeNull();
    expect(document.getElementById("case-meta").textContent).not.toContain("FQbv");
    expect(wallet().textContent).toContain("FQbv…5Lzo");
    expect(within(wallet()).getByText("sign out")).toBeTruthy();
    expect(wallet().closest(".side")).toBeTruthy();
    expect(wallet().closest("#case-index")).toBeNull();
    expect(document.getElementById("case-bar").contains(wallet())).toBe(false);
    /* What it may do is said where a new token is asked for. */
    await waitFor(() => expect(allowance()).toContain("Signed in as FQbv…5Lzo · 1 free analysis"));
  });

  it("the header says what is happening: sign in, check your wallet, signed in as admin, sign out", async () => {
    state.admin = true;
    let release;
    const signed = new Promise(r => { release = r; });
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => { await signed; return { signature: new Uint8Array(64).fill(7) }; },
    } };
    renderInside();
    await opened("0142", "summary");
    const button = within(wallet()).getByText("sign in");
    /* What signing in means, on the control itself. */
    expect(button.getAttribute("title")).toContain("signs a message");
    expect(button.getAttribute("title")).toContain("No transaction");
    fireEvent.click(button);
    fireEvent.click(within(walletDialog()).getByRole("button", { name: "Connect wallet" }));
    await waitFor(() => expect(wallet().textContent).toContain("check your wallet…"));
    expect(wallet().dataset.state).toBe("signing");
    release();
    await waitFor(() => expect(wallet().dataset.state).toBe("signed-in"));
    expect(wallet().textContent).toContain("FQbv…5Lzo");
    expect(allowance()).toContain("admin, no limits");
    closePrompt();
    fireEvent.click(within(wallet()).getByText("sign out"));
    await waitFor(() => expect(within(wallet()).getByText("sign in")).toBeTruthy());
  });

  it("a wallet without earlier transactions hears it on sign-in, not after it pastes a token (C28)", async () => {
    state.eligible = false;
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    renderInside();
    await opened("0142", "summary");
    fireEvent.click(within(wallet()).getByText("sign in"));
    fireEvent.click(within(walletDialog()).getByRole("button", { name: "Connect wallet" }));
    await waitFor(() => expect(wallet().dataset.state).toBe("signed-in"));
    /* Before any token is pasted: the prompt says it as it opens. */
    const line = allowance();
    expect(line).toContain("cannot take a free analysis");
    expect(line).not.toContain("1 free analysis");
    expect(document.getElementById("ca").value).toBe("");
  });

  it("says how many free analyses are left, and that the wallet's is used once it analyzed a token", async () => {
    state.signedIn = true;
    renderInside();
    await opened("0142", "summary");
    await waitFor(() => expect(allowance()).toContain("1 free analysis (63 of 100 left this week)"));
    const asked = state.calls.filter(c => c === "getMe").length;
    state.freeUsed = true;
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await opened(NEW_CASE, "summary");
    await waitFor(() => expect(state.calls.filter(c => c === "getMe").length).toBeGreaterThan(asked));
    await waitFor(() => expect(allowance()).toContain("free analysis used"));
  });

  it("without a wallet in the browser, says how to get one", async () => {
    renderInside();
    await opened("0142", "summary");
    fireEvent.click(within(wallet()).getByText("sign in"));
    expect(walletDialog().textContent).toContain("No Solana wallet in this browser");
    expect(within(walletDialog()).getByRole("link", { name: "Get Phantom" }).getAttribute("href")).toBe("https://phantom.app/download");
  });
});

describe("the gate", () => {
  it("opens on the gate, and connecting a wallet stays there, on the contract field (not the example)", async () => {
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    render(<App />);
    expect(main()).toBeNull();
    expect(document.getElementById("ca-form")).toBeNull();
    fireEvent.click(document.getElementById("gate-connect"));
    fireEvent.click(within(walletDialog()).getByRole("button", { name: "Connect wallet" }));
    await waitFor(() => expect(document.getElementById("gate-wallet").textContent).toBe("signed in as FQbv…5Lzo"));
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
    expect(document.getElementById("gate-connect")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(document.getElementById("gate-ca")));
    expect(main()).toBeNull();
    expect(location.search).not.toContain("case=");
    expect(state.calls.filter(c => /^get(Case|Module) /.test(c))).toEqual([]);
  });

  it("the c key connects from the gate and stays there too", async () => {
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    render(<App />);
    fireEvent.keyDown(document.body, { key: "c" });
    fireEvent.click(within(walletDialog()).getByRole("button", { name: "Connect wallet" }));
    await waitFor(() => expect(document.getElementById("gate-wallet")).toBeTruthy());
    expect(main()).toBeNull();
  });

  it("a session from an earlier visit still opens on the gate: the bare address is the home", async () => {
    state.signedIn = true;
    render(<App />);
    /* The session is read (the gate knows the wallet), and the page stays on the gate. */
    await waitFor(() => expect(state.calls.some(c => c.startsWith("getMe"))).toBe(true));
    expect(document.getElementById("gate-ca")).toBeTruthy();
    expect(main()).toBeNull();
  });

  it("the bare address opens no case: nothing about one is asked of the API, and no example is offered", async () => {
    render(<App />);
    await waitFor(() => expect(state.calls).toContain("getMe"));
    await waitFor(() => expect(state.calls.some(c => c.startsWith("listRecentCases"))).toBe(true));
    /* Long enough for a case read in the background to have been asked for. */
    await new Promise(r => setTimeout(r, 300));
    expect(state.calls.filter(c => /^get(Case|Module|Link|Evidence) /.test(c))).toEqual([]);
    for (const gone of ["#enter-example", "#findings", "#spot"]) expect(document.querySelector(gone), gone).toBeNull();
    /* No fictional case anywhere on the home: gate, archive, proof, rules, foot. */
    expect(document.getElementById("top").textContent).not.toMatch(/0142|\$GRAIN|fictional|example case/i);
    /* e opened the example; it opens nothing now. */
    fireEvent.keyDown(document.body, { key: "e" });
    expect(main()).toBeNull();
    expect(location.search).toBe("");
  });

  it("a module with no case in the URL stays on the gate and asks for no case", async () => {
    history.replaceState(null, "", "/#holders");
    render(<App />);
    await waitFor(() => expect(state.calls).toContain("getMe"));
    await new Promise(r => setTimeout(r, 300));
    expect(document.querySelector(".gate")).toBeTruthy();
    expect(main()).toBeNull();
    expect(state.calls.filter(c => /^get(Case|Module) /.test(c))).toEqual([]);
  });

  it("without a wallet in the browser, the gate says how to get one and stays", async () => {
    render(<App />);
    fireEvent.click(document.getElementById("gate-connect"));
    expect(walletDialog().textContent).toContain("No Solana wallet in this browser");
    expect(within(walletDialog()).getByRole("link", { name: "Get Phantom" }).getAttribute("href")).toBe("https://phantom.app/download");
    expect(main()).toBeNull();
  });

  it("requires a wallet in the evaluator and finds the same mint in the public archive", async () => {
    render(<App />);
    expect(document.querySelector(".gate").textContent).toContain("Solana tokens");
    expect(document.getElementById("gate-ca").placeholder).toBe("Paste a Solana token mint");
    expect(document.getElementById("enter-example")).toBeNull();
    fireEvent.change(document.getElementById("gate-ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("gate-form"));
    const dialog = await screen.findByRole("dialog", { name: "Connect wallet" });
    expect(dialog.textContent).toContain(REAL_MINT);
    expect(state.calls).not.toContain(`createCase ${REAL_MINT}`);
    expect(document.getElementById("gate-hunt-track")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    const archive = screen.getByRole("region", { name: "Case archive" });
    const input = within(archive).getByRole("textbox", { name: "Archived Solana mint" });
    const search = within(archive).getByRole("button", { name: "Search archive" });
    fireEvent.change(input, { target: { value: REAL_MINT } });
    fireEvent.click(search);
    await waitFor(() => expect(within(archive).getAllByRole("link", { name: /BARCORE/ }).some(a =>
      a.getAttribute("href") === `?case=${NEW_CASE}&build_id=${ARCHIVED_BUILD}`)).toBe(true));
    fireEvent.change(input, { target: { value: WALLET } });
    fireEvent.click(search);
    await waitFor(() => expect(within(archive).getByRole("status").textContent).toBe("No finished case for this mint."));
    expect(state.calls.filter(call => call.startsWith("createCase"))).toEqual([]);
    expect(state.signedIn).toBe(false);
  });

  it("keeps the requested mint in view as results arrive and lets the reader open an available section", async () => {
    state.signedIn = true;
    const queued = Object.fromEntries(["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"].map(m => [m, "queued"]));
    state.newCase = { modules: queued, queue: { state: "waiting", position: 2, free: true } };
    render(<App />);
    await waitFor(() => expect(document.getElementById("gate-wallet")).toBeTruthy());
    fireEvent.change(document.getElementById("gate-ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("gate-form"));
    const status = () => document.querySelector("#gate-hunt [role=status]")?.textContent;
    await waitFor(() => expect(status()).toContain("Waiting to start · #2 in line."));
    const track = document.getElementById("gate-hunt-track");
    expect(track.getAttribute("data-phase")).toBe("queued");
    const cat = track.querySelector(".hunt-cat");
    const wondering = () => cat.querySelector(".hunt-question").dataset.visible;
    const sitting = cat.querySelector("path").getAttribute("d");
    expect(wondering()).toBe("true");
    expect(status()).toContain("9XUC…pump");
    const emit = modules => {
      state.newCase = { modules, queue: { state: "building", position: null, free: true } };
      act(() => state.listeners.forEach(fn => fn({ case_id: NEW_CASE, modules })));
    };
    emit({ ...queued, watchlists: "ready", summary: "building" });
    await waitFor(() => expect(status()).toContain("Analyzing onchain data."));
    expect(track.getAttribute("data-phase")).toBe("reading");
    emit({ ...queued, watchlists: "ready", overview: "partial", summary: "building" });
    expect(status()).toContain("Some results are ready. The rest of the analysis is still running.");
    expect(track.getAttribute("data-phase")).toBe("results");
    fireEvent.transitionRun(cat);
    expect(wondering()).toBe("false");
    expect(cat.querySelector("path").getAttribute("d")).not.toBe(sitting);
    fireEvent.transitionEnd(cat);
    expect(wondering()).toBe("false");
    await waitFor(() => expect(wondering()).toBe("true"));
    expect(cat.querySelector("path").getAttribute("d")).toBe(sitting);
    /* Still waiting, it is lost: the question mark and a drop of sweat stay with it while it looks back
       over its shoulder and ahead again. */
    const drop = cat.querySelector(".hunt-drop");
    expect(drop.dataset.visible).toBe("true");
    await waitFor(() => expect(cat.querySelector("path").getAttribute("d")).not.toBe(sitting), { timeout: 3000 });
    expect(wondering()).toBe("true");
    expect(drop.dataset.visible).toBe("true");
    await waitFor(() => expect(cat.querySelector("path").getAttribute("d")).toBe(sitting), { timeout: 3000 });
    expect(status()).toContain("9XUC…pump");
    expect(main()).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open case" }));
    await opened(NEW_CASE, "overview");
    expect(location.search).toBe(`?case=${NEW_CASE}`);
    emit({ ...queued, watchlists: "ready", overview: "partial", summary: "partial" });
    expect(location.hash).toBe("#overview");
  });

  it("a new token from the gate asks for the wallet there, then builds the case", async () => {
    state.requireWallet = true;
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    render(<App />);
    fireEvent.change(document.getElementById("gate-ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("gate-form"));
    expect(document.getElementById("gate-hunt-track")).toBeNull();
    const dialog = await screen.findByRole("dialog", { name: "Connect wallet" });
    expect(dialog.textContent).toContain(REAL_MINT);
    expect(document.getElementById("gate-hunt-track")).toBeNull();
    const continueButton = within(dialog).getByRole("button", { name: "Connect wallet and continue" });
    fireEvent.click(continueButton);
    await opened(NEW_CASE, "summary");
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
  });

  it("keeps a rejected signature in the dialog and dismissing a pending signature preserves the mint without starting a case", async () => {
    state.requireWallet = true;
    let approve;
    const pendingSignature = new Promise(resolve => { approve = resolve; });
    const signMessage = vi.fn()
      .mockRejectedValueOnce(new Error("Declined"))
      .mockReturnValueOnce(pendingSignature);
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage,
    } };
    render(<App />);
    const mint = document.getElementById("gate-ca");
    fireEvent.change(mint, { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("gate-form"));
    const dialog = await screen.findByRole("dialog", { name: "Connect wallet" });
    const connect = within(dialog).getByRole("button", { name: "Connect wallet and continue" });
    fireEvent.click(connect);
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toContain("The wallet did not sign."));
    expect(walletDialog()).toBe(dialog);
    fireEvent.click(connect);
    await waitFor(() => expect(signMessage).toHaveBeenCalledTimes(2));
    fireEvent.keyDown(dialog, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Connect wallet" })).toBeNull();
    expect(mint.value).toBe(REAL_MINT);
    expect(document.activeElement).toBe(mint);
    await act(async () => { approve({ signature: new Uint8Array(64).fill(7) }); });
    expect(state.calls.filter(call => call === `createCase ${REAL_MINT}`)).toHaveLength(0);
    expect(document.getElementById("gate-hunt-track")).toBeNull();
  });

  it("on a phone without a wallet, offers to open the page inside Phantom or Solflare, contract included", async () => {
    state.requireWallet = true;
    const matchMedia = globalThis.matchMedia;
    globalThis.matchMedia = q => ({ matches: q === "(pointer: coarse)", media: q, addEventListener() {}, removeEventListener() {} });
    try {
      render(<App />);
      fireEvent.change(document.getElementById("gate-ca"), { target: { value: REAL_MINT } });
      fireEvent.submit(document.getElementById("gate-form"));
      const dialog = await screen.findByRole("dialog", { name: "Connect wallet" });
      expect(within(dialog).getByRole("link", { name: "Open in Phantom" })).toBeTruthy();
      const phantom = new URL(document.getElementById("open-in-phantom").getAttribute("href"));
      expect(phantom.href.startsWith("https://phantom.app/ul/browse/")).toBe(true);
      const page = new URL(decodeURIComponent(phantom.pathname.replace("/ul/browse/", "")));
      expect(page.searchParams.get("mint")).toBe(REAL_MINT);
      expect(phantom.searchParams.get("ref")).toBe(location.origin);
      expect(document.getElementById("open-in-solflare").getAttribute("href")).toMatch(/^https:\/\/solflare\.com\/ul\/v1\/browse\//);
    } finally {
      globalThis.matchMedia = matchMedia;
    }
  });

  it("lists cases analyzed recently, which open for free; a token's own name is shown quoted", async () => {
    render(<App />);
    await waitFor(() => expect(document.getElementById("recent-gate")).toBeTruthy());
    const first = document.querySelector("#recent-gate a");
    expect(first.getAttribute("href")).toBe(`?case=${NEW_CASE}`);
    expect(first.textContent).toContain("$BARCORE");
    expect(first.textContent).toContain("“Verified by Sniffer”");
    expect(first.textContent).toContain("with gaps");
  });
});

/* CaseSimple left the stage in step 1 (approved as a transitional regression until step 3): nothing on the
   stage reads GET /cases/{id}/signals for now. lib/signals.js, which derives the lines from the modules, keeps
   its own tests (signals.test.js). */
describe("the case in short on the API", () => {
  it("the summary uses the API's lines and gist once the case is complete (C26)", async () => {
    state.signals = {
      gist: "The creator signed other wallets' buys at launch.",
      counts: { off: 1, ok: 0, na: 0 },
      complete: true,
      items: [{ id: "launch_cosigned-F-01", kind: "off", title: "The creator signed other wallets' buys at launch", why: "The creator signed 2 buys by other wallets among the first transactions after the launch.", level: "fact", ev: ["E-04"], module: "deployer" }],
      more: 0,
    };
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await waitFor(() => expect(document.querySelector("#case-signals .gist")?.textContent).toBe("The creator signed other wallets' buys at launch."));
    const off = document.querySelector('#case-signals [data-kind="off"]');
    expect(off.textContent).toContain("The creator signed other wallets' buys at launch");
    fireEvent.click(within(off).getByText("why"));
    expect(within(off).getByText("→ 05. deployer").getAttribute("href")).toBe("#deployer");
  });
});

describe("the case in short, a case built before the API had lines", () => {
  it("an answer with no lines makes the summary derive them from the modules instead of showing an empty case", async () => {
    state.signals = { gist: "We couldn't read enough of this token to say anything. Try again in a few minutes.", counts: { off: 0, ok: 0, na: 0 }, complete: true, items: [], more: 0 };
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await waitFor(() => expect(document.querySelector('#case-signals [data-kind="off"]')?.textContent).toContain("Linked wallets hold 18.4% of the supply"));
    expect(document.getElementById("case-signals").textContent).not.toContain("We couldn't read enough");
  });
});

describe("links to the explorer (C02)", () => {
  it("a real case: each transaction of an evidence and the token open on Solscan, in a new tab", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "summary");
    fireEvent.click(node("overview"));
    await opened(NEW_CASE, "overview");
    const token = document.getElementById("token-on-solscan");
    expect(token.getAttribute("href")).toMatch(/^https:\/\/solscan\.io\/token\/[1-9A-HJ-NP-Za-km-z]{32,44}$/);
    expect(token.getAttribute("target")).toBe("_blank");
    fireEvent.click(main().querySelector("button.ev"));
    await waitFor(() => expect(document.getElementById("drawer-explorer")).toBeTruthy());
    const link = document.querySelector("#drawer-explorer a");
    expect(link.getAttribute("href")).toBe(`https://solscan.io/tx/${SIGNATURE}`);
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("the example case links nothing: its signatures and mint are fictional", async () => {
    renderInside();
    await opened("0142", "summary");
    fireEvent.click(node("overview"));
    await opened("0142", "overview");
    expect(document.getElementById("token-on-solscan")).toBeNull();
    fireEvent.click(main().querySelector("button.ev"));
    await waitFor(() => expect(document.getElementById("cite-text")).toBeTruthy());
    expect(document.getElementById("drawer-explorer")).toBeNull();
  });
});

describe("a real case", () => {
  it("is remembered in this browser: the desk offers to go back to it from another case", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    const first = render(<App />);
    await opened(NEW_CASE, "summary");
    openPrompt();
    expect(document.getElementById("prompt-sheet")).toBeTruthy();
    expect(document.getElementById("last-case")).toBeNull();
    first.unmount();
    history.replaceState(null, "", "/");
    renderInside();
    await opened("0142", "summary");
    openPrompt();
    expect(document.querySelector("#last-case a").getAttribute("href")).toBe(`?case=${NEW_CASE}`);
  });

  it("has no tour: no button for it, and t walks nothing", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "summary");
    expect(document.getElementById("tour-btn")).toBeNull();
    fireEvent.keyDown(document.body, { key: "t" });
    expect(document.getElementById("motd-status").textContent).not.toMatch(/TOUR/);
  });
});

describe("the build log", () => {
  it("says the case is in line, logs each module with its time behind l, keeps a clock, and never moves the frame", async () => {
    state.signedIn = true;
    const queued = Object.fromEntries(["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"].map(m => [m, "queued"]));
    state.newCase = { modules: queued, queue: { state: "waiting", position: 2, free: true } };
    renderInside();
    await opened("0142", "summary");
    investigate(REAL_MINT);
    const motd = () => document.getElementById("motd-status").textContent;
    await waitFor(() => expect(motd()).toBe("IN LINE #2"));
    expect(document.getElementById("motd-clock").textContent).toMatch(/^\d+:\d\d$/);
    /* The clock ticks outside the announcement. */
    expect(document.getElementById("motd-status").contains(document.getElementById("motd-clock"))).toBe(false);
    expect(document.getElementById("case-meta").querySelector(".read").textContent).toBe("Read ····-··-·· ··:·· UTC");
    /* No node opens while nothing is readable: the overview, and it stays. */
    expect(location.hash).toBe("#overview");
    fireEvent.keyDown(document.body, { key: "l" });
    const log = () => document.getElementById("build-entries").textContent;
    expect(log()).toContain("Analysis requested for 9XUC…pump");
    expect(log()).toContain("Waiting for a free slot · #2 in line");
    expect(document.querySelector(".mascot")).toBeNull();

    const emit = modules => state.listeners.forEach(fn => fn({ case_id: NEW_CASE, modules }));
    act(() => emit({ ...queued, overview: "building" }));
    await waitFor(() => expect(motd()).toBe("READING · □□□□□□□□□ 0/9"));
    expect(log()).toMatch(/Overview started/i);
    expect(node("overview").querySelector(".glyph").dataset.status).toBe("building");

    act(() => emit({ ...queued, overview: "ready", holders: "partial", security: "building" }));
    await waitFor(() => expect(log()).toMatch(/Overview ready \(\d/i));
    expect(log()).toMatch(/ready, with gaps/);
    expect(motd()).toBe("READING · ■■□□□□□□□ 2/9");
    expect(node("holders").querySelector(".glyph").dataset.status).toBe("partial");
    expect(node("security").querySelector(".glyph").dataset.status).toBe("building");
    expect(node("summary").querySelector(".glyph").dataset.status).toBe("queued");

    const done = Object.fromEntries(Object.keys(queued).map(m => [m, "ready"]));
    act(() => emit(done));
    await waitFor(() => expect(motd()).toBe("9/9 READ"));
    expect(document.getElementById("motd-clock")).toBeNull();
    expect(log()).toMatch(/Case built in/);
    /* The node the case opened on is still the one on screen. */
    expect(location.hash).toBe("#overview");
  });
});

describe("dates", () => {
  it("a module shows its own read date only where it differs from the case's", async () => {
    state.moduleReadAt = { holders: "2026-11-13T10:00:00Z" };
    history.replaceState(null, "", `/?case=${NEW_CASE}#holders`);
    render(<App />);
    await opened(NEW_CASE, "holders");
    const meta = () => document.getElementById("module-meta").textContent;
    expect(meta()).toBe("Sources indexer, solana-rpc, service-labels · Read 2026-11-13 10:00 UTC");
    expect(document.getElementById("case-meta").textContent).toContain("Read 2026-10-19 14:22 UTC");
    fireEvent.click(node("overview"));
    await opened(NEW_CASE, "overview");
    expect(meta()).toBe("Sources solana-rpc, metaplex, market-aggregator");
    expect(document.getElementById("app").textContent).not.toMatch(/built/i);
  });
});

describe("the case's actions report in the MOTD", () => {
  it("an export that fails says why on the MOTD's line, and the line stays until the next action", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "summary");
    state.caseUnreadable = "The API is not answering.";
    fireEvent.keyDown(document.body, { key: "x" });
    fireEvent.click(screen.getByRole("button", { name: /executive report/i }));
    const motd = () => document.getElementById("motd-status").textContent;
    await waitFor(() => expect(motd()).toBe("EXPORT FAILED · The report could not be prepared: The API is not answering."));
    expect(document.getElementById("export-btn").disabled).toBe(false);
    expect(document.querySelectorAll('#app [role="status"]')).toHaveLength(1);
    /* Escape clears it, and the line goes back to what was read. */
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(motd()).toBe("9/9 READ");
  });
});

describe("one wallet in the frame", () => {
  it("signed in: the address once, in the bar; no pills, no second wallet, no wallet in the meta line", async () => {
    state.signedIn = true;
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "summary");
    await waitFor(() => expect(wallet().dataset.state).toBe("signed-in"));
    const clone = document.getElementById("app").cloneNode(true);
    clone.querySelectorAll("#app-main, .sr-only, .ps1").forEach(n => n.remove());
    const text = clone.textContent;
    const times = re => (text.match(re) || []).length;
    expect(document.querySelectorAll("#wallet-bar")).toHaveLength(1);
    expect(document.getElementById("wallet-header")).toBeNull();
    expect(times(/FQbv/g)).toBe(1);
    expect(times(/live/gi)).toBe(1);
    expect(times(/solana/gi)).toBe(1);
    expect(times(new RegExp(`case ${NEW_CASE}`, "gi"))).toBe(1);
    expect(times(/9XUC/g)).toBe(1);
    expect(times(/\d{4}-\d\d-\d\d/g)).toBe(1);
    expect(times(/demo/gi)).toBe(0);
    expect(document.querySelectorAll("#app .pill")).toHaveLength(0);
  });
});

describe("the whitelist", () => {
  const openForm = async () => {
    render(<App />);
    const link = await screen.findByRole("button", { name: "join the whitelist" });
    expect(link.getAttribute("aria-haspopup")).toBe("dialog");
    /* On the gate, in the row of other ways in, not in place of the one filled button. */
    expect(link.closest(".gate-alt")).not.toBeNull();
    fireEvent.click(link);
    return { link, dialog: await screen.findByRole("dialog", { name: "Join the whitelist" }) };
  };

  it("takes an email and a wallet, posts them, and says the wallet is on the list", async () => {
    const { dialog } = await openForm();
    fireEvent.change(within(dialog).getByLabelText("Email"), { target: { value: " cat@example.com " } });
    fireEvent.change(within(dialog).getByLabelText("Solana wallet"), { target: { value: WALLET } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Join the whitelist" }));
    await waitFor(() => expect(within(dialog).getByRole("status").textContent).toContain("You're on the list"));
    expect(state.whitelist).toEqual([{ email: "cat@example.com", wallet: WALLET }]);
    expect(within(dialog).queryByRole("textbox")).toBeNull();
  });

  it("checks both fields before sending, and says which one is wrong", async () => {
    const { dialog } = await openForm();
    const email = within(dialog).getByLabelText("Email");
    const wallet = within(dialog).getByLabelText("Solana wallet");
    fireEvent.change(email, { target: { value: "not-an-email" } });
    fireEvent.change(wallet, { target: { value: WALLET } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Join the whitelist" }));
    expect(within(dialog).getByRole("alert").textContent).toBe("Enter a valid email address.");
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(wallet.getAttribute("aria-invalid")).toBeNull();
    fireEvent.change(email, { target: { value: "cat@example.com" } });
    fireEvent.change(wallet, { target: { value: "0xabc" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Join the whitelist" }));
    expect(within(dialog).getByRole("alert").textContent).toMatch(/Solana wallet/);
    expect(wallet.getAttribute("aria-invalid")).toBe("true");
    expect(state.whitelist).toEqual([]);
    expect(state.calls.some(c => c.startsWith("joinWhitelist"))).toBe(false);
  });

  it("shows the API's refusal as it comes, and the form stays to try again", async () => {
    state.whitelistError = { code: "rate_limited", message: "Too many requests. Try again in 40 s." };
    const { dialog } = await openForm();
    fireEvent.change(within(dialog).getByLabelText("Email"), { target: { value: "cat@example.com" } });
    fireEvent.change(within(dialog).getByLabelText("Solana wallet"), { target: { value: WALLET } });
    fireEvent.click(within(dialog).getByRole("button", { name: "Join the whitelist" }));
    await waitFor(() => expect(within(dialog).getByRole("alert").textContent).toBe("Too many requests. Try again in 40 s."));
    expect(within(dialog).getByLabelText("Email")).toBeTruthy();
  });

  it("closes with Close and gives the focus back to its link", async () => {
    const { link, dialog } = await openForm();
    fireEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Join the whitelist" })).toBeNull());
    expect(document.activeElement).toBe(link);
  });
});
