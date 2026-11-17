/* The page against a real API: a case other than 0142, evidence read through the API, a view that
   breaks, a case that does not exist, and the wallet. The API here is the mock's data behind the real
   API's shape (case ids from createCase, auth methods), so every call can be checked. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const state = vi.hoisted(() => ({ calls: [], breakModule: null, requireWallet: false, signedIn: false, admin: false, listeners: [], newCase: null,
  eligible: true, freeUsed: false, rebuild: null, createErrors: [], signals: null }));
const NEW_CASE = "abc123def456";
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
      const res = await mock.getCase(DEMO);
      if (id !== DEMO && state.newCase) return { ...res, data: { ...res.data, id, mint: REAL_MINT, modules: state.newCase.modules, queue: state.newCase.queue } };
      return id === DEMO ? res : { ...res, data: { ...res.data, id, mint: REAL_MINT, modules: all("ready") } };
    },
    async getModule(id, m) {
      log("getModule", id, m);
      const res = await mock.getModule(DEMO, m);
      if (state.breakModule === m) return { ...res, data: { ...res.data, checks: null, timeline: null, links: null } };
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
    getMe: async () => {
      log("getMe");
      return { ok: true, data: { wallet: state.signedIn ? WALLET : null, free_analysis_used: state.signedIn && state.freeUsed, ...(state.signedIn ? { eligible: state.eligible } : {}) }, error: null, meta: { route: "GET /auth/me" } };
    },
    listRecentCases: async () => ({ ok: true, data: [
      { case_id: NEW_CASE, mint: REAL_MINT, name: "Verified by Threadline", symbol: "BARCORE", read_at: "2026-11-17T10:00:00Z", status: "partial" },
    ], error: null, meta: { read_at: "2026-11-17T10:00:00Z", sources: [], route: "GET /recent-cases" } }),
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
/** Waits until the module was asked for under this case id and its payload has rendered. */
const opened = (caseId, module) =>
  waitFor(() => {
    expect(state.calls).toContain(`getModule ${caseId} ${module}`);
    /* A real case does not show the route, only keeps it in data-route: the same check, out of sight. */
    expect(main().querySelector(".read-at")?.dataset.route).toBe(`GET /cases/0142/modules/${module}`);
  }, { timeout: 3000 });

/** Renders the page and goes past the gate the way a reader without a wallet does. */
function renderInside() {
  render(<App />);
  fireEvent.click(document.getElementById("enter-example"));
}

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
  localStorage.clear();
  history.replaceState(null, "", "/");
  delete globalThis.phantom;
});

describe("a case the API opened", () => {
  it("uses the case id POST /cases answered for every later call, and stops describing case 0142", async () => {
    renderInside();
    await opened("0142", "overview");
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await opened(NEW_CASE, "overview");
    expect(location.search).toBe(`?case=${NEW_CASE}`);
    expect(document.getElementById("case-meta").textContent).toContain(`case ${NEW_CASE}`);
    expect(document.getElementById("case-meta").textContent).not.toContain("18 evidence items");
    expect(screen.getByText("Live data")).toBeTruthy();
    expect(document.querySelector("#tab-holders .c").textContent).toBe("ready");
    expect(document.querySelector("#demo h2").textContent).toBe(`Case ${NEW_CASE} · Grain $GRAIN`);
    fireEvent.click(document.getElementById("tab-cases"));
    await opened(NEW_CASE, "cases");
    expect(main().textContent).toContain(`Case ${NEW_CASE} is open.`);
  });

  it("opens the case named in the URL", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "overview");
    expect(state.calls).toContain(`getCase ${NEW_CASE}`);
    /* API routes are the contract's business, not the reader's: not shown in a real case. */
    expect(main().querySelector(".read-at code")).toBeNull();
    expect(main().textContent).not.toContain("GET /cases/");
  });

  it("says when the case in the URL does not exist, with a way back", async () => {
    history.replaceState(null, "", "/?case=nope");
    render(<App />);
    await waitFor(() => expect(main().textContent).toContain("No case nope."));
    /* Straight into the example case: "./" would land on the gate since the landing has one. */
    expect(within(main()).getByText("Open the example case").getAttribute("href")).toBe("?case=0142");
  });

  it("a shared link (?case=…&view=findings) opens what people with the link see, past the gate", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}&view=findings`);
    render(<App />);
    await waitFor(() => expect(document.querySelector(".share-banner")?.textContent).toContain("This is what people with the link see"));
    expect(document.querySelector(".gate")).toBeNull();
    expect(document.getElementById("tab-cases").getAttribute("aria-selected")).toBe("true");
  });
});

describe("an analysis that could not start", () => {
  it("a failure that passes offers to try again, and trying again opens the case", async () => {
    state.createErrors = [{ code: "chain_unavailable", message: "The chain could not be read right now to check this mint. Try again in a minute." }];
    renderInside();
    await opened("0142", "overview");
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await waitFor(() => expect(document.getElementById("ca-error").textContent).toContain("could not be read right now"));
    fireEvent.click(document.getElementById("ca-retry"));
    await opened(NEW_CASE, "overview");
  });

  it("the day's cap says when it resets and offers no retry that cannot work", async () => {
    state.createErrors = [{ code: "daily_limit_reached", message: "Today's budget for reading the chain is spent. New analyses open again at 00:00 UTC (in about 5 h). Cases already analyzed still open for free." }];
    renderInside();
    await opened("0142", "overview");
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await waitFor(() => expect(document.getElementById("ca-error").textContent).toContain("00:00 UTC"));
    expect(document.getElementById("ca-retry")).toBeNull();
    expect(document.getElementById("ca-signin")).toBeNull();
  });
});

describe("live landing", () => {
  it("leaves the contract field empty, and labels the demo case as a fictional example", async () => {
    renderInside();
    await opened("0142", "overview");
    expect(document.getElementById("ca").value).toBe("");
    expect(document.getElementById("ca").getAttribute("placeholder")).toContain("pump.fun contract");
    expect(document.querySelector("#demo h2").textContent).toBe("Example: case 0142 · $GRAIN (fictional)");
  });
});

describe("holder links", () => {
  it("show the evidence the API returns, with the link's level, not the fixture's", async () => {
    renderInside();
    await opened("0142", "overview");
    fireEvent.click(document.getElementById("tab-holders"));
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
    await opened("0142", "overview");
    fireEvent.click(document.getElementById("tab-security"));
    await waitFor(() => expect(main().textContent).toContain("This part could not be shown."));
    fireEvent.click(document.getElementById("tab-deployer"));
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
    await waitFor(() => expect(document.body.textContent).toContain(`Analysis requested for ${REAL_MINT.slice(0, 4)}`));
  });
});

describe("open gaps", () => {
  it("social lists what it could not verify, not only its partial gaps", async () => {
    renderInside();
    await opened("0142", "overview");
    fireEvent.click(document.getElementById("tab-social"));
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
    await opened("0142", "overview");
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await waitFor(() => expect(document.getElementById("ca-error").textContent).toBe("Connect a wallet to analyze a new token."));
    fireEvent.click(document.getElementById("ca-signin"));
    await opened(NEW_CASE, "overview");
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
    expect(document.getElementById("case-meta").textContent).toContain("wallet FQbv…5Lzo");
    const header = document.getElementById("wallet-header");
    expect(header.textContent).toContain("Signed in FQbv…5Lzo");
    expect(header.textContent).toContain("1 free analysis");
    expect(within(header).getByText("Sign out")).toBeTruthy();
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
    await opened("0142", "overview");
    const header = () => document.getElementById("wallet-header");
    const button = within(header()).getByText("Sign in with wallet");
    expect(header().textContent).toContain("signs a message · no transaction");
    fireEvent.click(button);
    await waitFor(() => expect(header().textContent).toContain("Check your wallet…"));
    release();
    await waitFor(() => expect(header().textContent).toContain("admin · no limits"));
    expect(document.getElementById("wallet-bar").textContent).toContain("admin · no limits");
    fireEvent.click(within(header()).getByText("Sign out"));
    await waitFor(() => expect(within(header()).getByText("Sign in with wallet")).toBeTruthy());
  });

  it("a wallet without earlier transactions hears it on sign-in, not after it pastes a token (C28)", async () => {
    state.eligible = false;
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    renderInside();
    await opened("0142", "overview");
    fireEvent.click(within(document.getElementById("wallet-header")).getByText("Sign in with wallet"));
    await waitFor(() => expect(document.getElementById("wallet-header").textContent).toContain("new wallet · no free analysis"));
    expect(document.getElementById("wallet-header").textContent).not.toContain("1 free analysis");
    expect(document.querySelector(".desk .fine").textContent).toContain("cannot take a free analysis");
  });

  it("says how many free analyses are left, and that the wallet's is used once it analyzed a token", async () => {
    state.signedIn = true;
    render(<App />);
    await opened("0142", "overview");
    await waitFor(() => expect(document.querySelector(".desk .fine").textContent).toContain("1 free analysis (63 of 100 left this week)"));
    const asked = state.calls.filter(c => c === "getMe").length;
    state.freeUsed = true;
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await opened(NEW_CASE, "overview");
    await waitFor(() => expect(document.getElementById("wallet-header").textContent).toContain("free analysis used"));
    expect(state.calls.filter(c => c === "getMe").length).toBeGreaterThan(asked);
  });

  it("without a wallet in the browser, says how to get one", async () => {
    renderInside();
    await opened("0142", "overview");
    fireEvent.click(within(document.getElementById("wallet-header")).getByText("Sign in with wallet"));
    await waitFor(() => expect(document.querySelector("#wallet-header .wallet-error").textContent).toContain("No Solana wallet in this browser"));
    expect(within(document.getElementById("wallet-header")).getByText("Get Phantom").getAttribute("href")).toBe("https://phantom.app/download");
  });
});

describe("the gate", () => {
  it("opens on the gate, and connecting a wallet goes straight to the workspace", async () => {
    globalThis.phantom = { solana: {
      connect: async () => ({ publicKey: { toBase58: () => WALLET } }),
      signMessage: async () => ({ signature: new Uint8Array(64).fill(7) }),
    } };
    render(<App />);
    expect(main()).toBeNull();
    expect(document.getElementById("ca-form")).toBeNull();
    fireEvent.click(document.getElementById("gate-connect"));
    await opened("0142", "overview");
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
    expect(document.getElementById("wallet-header").textContent).toContain("Signed in FQbv…5Lzo");
    expect(document.getElementById("ca-form")).toBeTruthy();
  });

  it("a session from an earlier visit skips the gate", async () => {
    state.signedIn = true;
    render(<App />);
    await opened("0142", "overview");
    expect(document.getElementById("gate-ca")).toBeNull();
  });

  it("without a wallet in the browser, the gate says how to get one and stays", async () => {
    render(<App />);
    fireEvent.click(document.getElementById("gate-connect"));
    await waitFor(() => expect(document.querySelector(".gate-error").textContent).toContain("No Solana wallet in this browser"));
    expect(within(document.querySelector(".gate-error")).getByText("Get Phantom").getAttribute("href")).toBe("https://phantom.app/download");
    expect(main()).toBeNull();
  });

  it("asks for the contract first: a token already analyzed opens from the gate without a wallet", async () => {
    render(<App />);
    expect(document.querySelector(".gate").textContent).toContain("Solana · pump.fun");
    expect(document.getElementById("enter-example").textContent).toBe("[ see an example case ]");
    fireEvent.change(document.getElementById("gate-ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("gate-form"));
    await opened(NEW_CASE, "overview");
    expect(state.calls).not.toContain(`authVerify ${WALLET} signed`);
    expect(document.querySelector(".gate")).toBeNull();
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
    await waitFor(() => expect(document.getElementById("gate-ca-error").textContent).toBe("Connect a wallet to analyze a new token."));
    fireEvent.click(document.getElementById("gate-ca-signin"));
    await opened(NEW_CASE, "overview");
    expect(state.calls).toContain(`authVerify ${WALLET} signed`);
  });

  it("on a phone without a wallet, offers to open the page inside Phantom or Solflare, contract included", async () => {
    state.requireWallet = true;
    const matchMedia = globalThis.matchMedia;
    globalThis.matchMedia = q => ({ matches: q === "(pointer: coarse)", media: q, addEventListener() {}, removeEventListener() {} });
    try {
      render(<App />);
      fireEvent.change(document.getElementById("gate-ca"), { target: { value: REAL_MINT } });
      fireEvent.submit(document.getElementById("gate-form"));
      await waitFor(() => expect(document.getElementById("gate-ca-signin")).toBeTruthy());
      fireEvent.click(document.getElementById("gate-ca-signin"));
      await waitFor(() => expect(document.getElementById("open-in-phantom")).toBeTruthy());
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
    expect(first.textContent).toContain("“Verified by Threadline”");
    expect(first.textContent).toContain("with gaps");
  });
});

describe("the case in short on the API", () => {
  it("uses the API's lines and gist once the case is complete (C26); the map still comes from the modules", async () => {
    state.signals = {
      gist: "The creator signed other wallets' buys at launch.",
      counts: { off: 1, ok: 0, na: 0 },
      complete: true,
      items: [{ id: "launch_cosigned-F-01", kind: "off", title: "The creator signed other wallets' buys at launch", why: "The creator signed 2 buys by other wallets among the first transactions after the launch.", level: "fact", ev: ["E-04"], module: "deployer" }],
      more: 0,
    };
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await waitFor(() => expect(document.querySelector("#simple-signals .gist")?.textContent).toBe("The creator signed other wallets' buys at launch."));
    expect(document.querySelector('#simple-signals [data-kind="off"]').textContent).toContain("The creator signed other wallets' buys at launch");
    fireEvent.click(document.getElementById("simple-tab-map"));
    expect(document.querySelector("#simple-map svg.graph")).toBeTruthy();
  });
});

describe("the case in short, a case built before the API had lines", () => {
  it("answers no lines: the page derives them from the modules instead of showing an empty case", async () => {
    state.signals = { gist: "We couldn't read enough of this token to say anything. Try again in a few minutes.", counts: { off: 0, ok: 0, na: 0 }, complete: true, items: [], more: 0 };
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await waitFor(() => expect(document.querySelector('#simple-signals [data-kind="off"]')?.textContent).toContain("Linked wallets hold 18.4% of the supply"));
    expect(document.getElementById("simple-signals").textContent).not.toContain("We couldn't read enough");
  });
});

describe("links to the explorer (C02)", () => {
  it("a real case: each transaction of an evidence and the token open on Solscan, in a new tab", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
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
    await opened(NEW_CASE, "overview");
    expect(document.getElementById("last-case")).toBeNull();
    first.unmount();
    history.replaceState(null, "", "/");
    renderInside();
    await opened("0142", "overview");
    expect(document.querySelector("#last-case a").getAttribute("href")).toBe(`?case=${NEW_CASE}`);
  });

  it("has no tour: the tour walks the example case only", async () => {
    history.replaceState(null, "", `/?case=${NEW_CASE}`);
    render(<App />);
    await opened(NEW_CASE, "overview");
    expect(document.getElementById("tour-btn")).toBeNull();
  });
});

describe("the build log", () => {
  it("says the case is in line, logs each module with its time, keeps a clock, and folds when done", async () => {
    const queued = Object.fromEntries(["overview", "holders", "security", "deployer", "funding", "social", "summary", "watchlists", "cases"].map(m => [m, "queued"]));
    state.newCase = { modules: queued, queue: { state: "waiting", position: 2, free: true } };
    renderInside();
    await opened("0142", "overview");
    fireEvent.change(document.getElementById("ca"), { target: { value: REAL_MINT } });
    fireEvent.submit(document.getElementById("ca-form"));
    await waitFor(() => expect(document.getElementById("build-state").textContent).toBe("In line · #2"));
    expect(document.getElementById("build-clock").textContent).toMatch(/^\d+:\d\d$/);
    const log = () => document.getElementById("build-entries").textContent;
    expect(log()).toContain("Analysis requested for 9XUC…pump");
    expect(log()).toContain("Waiting for a free slot · #2 in line");
    expect(document.querySelector(".mascot.waiting")).toBeTruthy();

    const emit = modules => state.listeners.forEach(fn => fn({ case_id: NEW_CASE, modules }));
    act(() => emit({ ...queued, overview: "building" }));
    await waitFor(() => expect(document.getElementById("build-state").textContent).toBe("Analyzing · 0 of 9 modules done"));
    expect(log()).toMatch(/Overview started/i);
    expect(document.querySelector(".mascot.working")).toBeTruthy();

    act(() => emit({ ...queued, overview: "ready", holders: "partial", security: "building" }));
    await waitFor(() => expect(log()).toMatch(/Overview ready \(\d/i));
    expect(log()).toMatch(/ready, with gaps/);

    const done = Object.fromEntries(Object.keys(queued).map(m => [m, "ready"]));
    act(() => emit(done));
    await waitFor(() => expect(document.getElementById("build-state").textContent).toMatch(/^Built in \d+:\d\d$/));
    expect(document.getElementById("build-entries")).toBeNull();
    fireEvent.click(within(document.getElementById("build-log")).getByText("show log"));
    expect(log()).toMatch(/Case built in/);
    expect(document.querySelector(".mascot.done")).toBeTruthy();
  });
});
