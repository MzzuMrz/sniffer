/* End-to-end flows through the real mock API (with its simulated latency), rendered in jsdom.
   The mock keeps state per test file, so tests that add notes or watches account for earlier ones. */
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App.jsx";
import { MODULES } from "../src/contract.js";

const main = () => document.getElementById("app-main");
const node = id => document.getElementById(`node-${id}`);
const head = () => document.getElementById("module-title");
const motd = () => document.getElementById("motd-status");
const caseMeta = () => document.getElementById("case-meta");
/** A single-key shortcut, pressed where focus is (the page, when nothing has it). */
const press = (key, init = {}) => fireEvent.keyDown(document.activeElement || document.body, { key, ...init });

/** Waits until the node's own payload has rendered: the view carries the route that served it. */
async function opened(id) {
  await waitFor(() => expect(main()?.dataset.route).toBe(`GET /cases/0142/modules/${id}`), { timeout: 2000 });
}

/** A wide screen, where the evidence is a zone of the stage instead of a dialog. */
const wide = q => ({ matches: q === "(min-width: 1100px)", media: q, addEventListener() {}, removeEventListener() {} });

/** A command's label as a wide screen shows it (the short word a narrow screen shows instead is left out). */
const label = el => [...el.childNodes].filter(n => !n.classList?.contains("short")).map(n => n.textContent).join("");

/** Renders the page, goes past the gate into the example case, and waits for the node it opens on: the answer, 01. summary. */
async function boot() {
  const page = render(<App />);
  fireEvent.click(document.getElementById("enter-example"));
  await opened("summary");
  return page;
}

/** The stage's frame as text: everything but the module's own view and what only a screen reader hears. */
function frameText() {
  const clone = document.getElementById("app").cloneNode(true);
  /* The prompts name the host, as a terminal does (sniffer:0142$): not the brand said twice. */
  clone.querySelectorAll("#app-main, .sr-only, .ps1").forEach(n => n.remove());
  return clone.textContent;
}
const times = (text, re) => (text.match(new RegExp(re.source, `${re.flags.replace("g", "")}g`)) || []).length;

beforeEach(() => {
  localStorage.clear();
  history.replaceState(null, "", "/");
});

describe("gate", () => {
  it("opens on the gate with three findings of the example case, and enters it", async () => {
    render(<App />);
    expect(main()).toBeNull();
    const findings = document.querySelectorAll("#findings .findings li");
    expect(findings.length).toBe(3);
    expect([...document.querySelectorAll("#findings button.ev")].map(b => b.dataset.ev)).toEqual(["E-04", "E-09", "E-03", "E-05", "E-06", "E-07"]);
    /* What it is and for which tokens, the contract field, and the example, on the first screen (the CTA is not behind the mark's animation). */
    const gate = document.querySelector(".gate");
    /* As a MUD's login screen: what Sniffer is in one sentence under the art, then one prompt that asks for the contract. */
    expect(document.getElementById("gate-pitch").textContent).toBe("Holders, deployer and linked wallets, with the transaction behind every link.");
    expect(gate.querySelector("label[for='gate-ca']").textContent).toBe("What is your contract:");
    expect(document.getElementById("gate-ca")).toBeTruthy();
    expect(gate.querySelector(".gate-act").classList.contains("reveal")).toBe(false);
    /* The other way in is one key, drawn as a key: brackets are the evidence's alone. */
    expect(document.getElementById("enter-example").textContent).toBe("e see the example case");
    expect(document.querySelector("#enter-example kbd.key").textContent).toBe("e");
    /* One prompt, and the other way in is one key: e opens the example, never while typing in the field. */
    fireEvent.keyDown(document.getElementById("gate-ca"), { key: "e" });
    expect(document.querySelector(".gate")).toBeTruthy();
    fireEvent.keyDown(document.body, { key: "e" });
    /* The case opens on its answer, and the stage says which node it is on. */
    await opened("summary");
    expect(head().textContent).toBe("01. Research summary");
    expect(location.hash).toBe("#summary");
    expect(document.querySelector(".gate")).toBeNull();
    /* The way to another token: the stage's one prompt, at its foot. At rest it says what it does; open,
       it starts empty (no Enter rebuilds a case by accident) and takes the line's place. */
    const promptBtn = document.getElementById("prompt-btn");
    expect(promptBtn.closest("#motd")).toBeTruthy();
    expect(promptBtn.textContent).toContain("/ analyze another token");
    expect(document.getElementById("case-bar").textContent).not.toContain("analyze another token");
    fireEvent.click(promptBtn);
    expect(document.getElementById("ca-form").closest("#motd")).toBeTruthy();
    expect(document.getElementById("ca").value).toBe("");
    expect(document.getElementById("keys-btn")).toBeNull();
    /* The MOTD steps out of sight but still announces. */
    expect(motd()).toBeTruthy();
  });

  it("a link to a case module skips the gate", async () => {
    history.replaceState(null, "", "/#security");
    render(<App />);
    await opened("security");
    expect(document.getElementById("gate-ca")).toBeNull();
    expect(head().textContent).toBe("04. Token security");
  });
});

describe("case shell", () => {
  it("boots on the summary with the case's read date in the meta line, the module's sources and each node's status", async () => {
    await boot();
    /* Identity, once: the ticker and the token's name, then the meta line. */
    await waitFor(() => expect(document.querySelector("#case-bar h1").textContent).toBe("$GRAIN Grain"));
    expect(caseMeta().textContent).toBe("Case 0142 · Read 2026-10-19 14:22 UTC · Solana mainnet · Demo");
    /* The module's own meta: its sources; its date only where it differs from the case's (here it does not). */
    /* The contract says "modules 01-06" in its own numbering; the frame says it in the index's. */
    expect(document.getElementById("module-meta").textContent).toBe("Sources derived from 02.–07.");
    /* Question, then answer: the module's question under its head. */
    expect(document.querySelector(".module-q").textContent).toBe(MODULES.find(m => m.id === "summary").answers);
    expect(node("summary").getAttribute("aria-current")).toBe("page");
    expect(node("summary").tabIndex).toBe(0);
    expect(node("holders").tabIndex).toBe(-1);
    expect(node("social").querySelector(".glyph").dataset.status).toBe("partial");
    expect(node("holders").querySelector(".glyph").dataset.status).toBe("ready");
    /* At rest the MOTD says what was read, never the date. */
    expect(motd().textContent).toBe("9/9 READ · 1 PARTIAL");
  });

  it("lists the nodes in the index's order as words, numbered, with the tools apart and no counters", async () => {
    await boot();
    const links = [...document.querySelectorAll("#case-index .index-list a")];
    expect(links.map(a => a.id)).toEqual(["summary", "overview", "holders", "security", "deployer", "funding", "social", "watchlists", "cases"].map(id => `node-${id}`));
    /* A table of contents: no type codes, no tree, no meters; the tools hang under their word. */
    expect(document.querySelectorAll("#case-index .kind, #case-index .tree, #case-index .gauge")).toHaveLength(0);
    expect(document.querySelector("#case-index .index-guide").textContent).toBe("tools");
    expect(links.map(a => a.querySelector(".n").textContent)).toEqual(["01.", "02.", "03.", "04.", "05.", "06.", "07.", "", ""]);
    expect(links.map(a => a.getAttribute("href"))).toContain("?case=0142#holders");
    /* The fixture's counters ("1 cluster", "4 alerts") and the word "ready" are not the frame's. */
    const text = document.getElementById("case-index").textContent;
    for (const m of MODULES) expect(text).not.toContain(m.count);
    expect(text).not.toMatch(/ready/);
  });

  it("opens the node named in the URL hash, and keeps it there", async () => {
    history.replaceState(null, "", "/#funding");
    render(<App />);
    await opened("funding");
    expect(location.hash).toBe("#funding");
    expect(head().textContent).toBe("06. Funding trace");
    /* The node is the URL's business, not the browser's storage. */
    expect(localStorage.getItem("tl-mod")).toBeNull();
  });

  it("switches modules from the index, by click and by arrow keys", async () => {
    await boot();
    fireEvent.click(node("security"));
    await opened("security");
    expect(main().querySelectorAll(".check")).toHaveLength(8);
    /* A pick by hand sends focus to the module's head. */
    expect(document.activeElement).toBe(head());
    node("security").focus();
    fireEvent.keyDown(node("security"), { key: "ArrowDown" });
    await opened("deployer");
    expect(document.activeElement).toBe(node("deployer"));
    expect(location.hash).toBe("#deployer");
  });

  it("marks a partial module and lists what it could not read, once, after the content", async () => {
    await boot();
    fireEvent.click(node("social"));
    await opened("social");
    const meta = document.getElementById("module-meta");
    /* The index's glyph says "partial"; the meta line says how much is missing and points to it. */
    expect(meta.textContent).toContain("1 not read ↓");
    expect(meta.textContent).not.toMatch(/partial/i);
    const gaps = document.getElementById("module-gaps");
    expect(gaps.textContent).toContain("archive-today did not answer on this read");
    /* After the view's content, never above it. */
    expect(main().lastElementChild).toBe(gaps);
    fireEvent.click(within(meta).getByText("1 not read ↓"));
    expect(document.activeElement).toBe(gaps);
    /* Said in the glyph, the meta line and the MOTD: no banner, no footer. */
    expect(node("social").querySelector(".glyph").dataset.status).toBe("partial");
    expect(times(document.getElementById("app").textContent, /partial/i)).toBeLessThanOrEqual(2);
  });

  it("explains a holder link and switches it from the edge list", async () => {
    await boot();
    fireEvent.click(node("holders"));
    await opened("holders");
    expect(head().textContent).toBe("03. Holder connections");
    /* The route stays out of the reading (it is in the network tab): only as data on the panel. */
    await waitFor(() => expect(document.getElementById("why").dataset.route).toBe("GET /cases/0142/links/f-subj"));
    expect(document.getElementById("why").textContent).not.toContain("GET /cases/");
    fireEvent.click(main().querySelector('#edge-list [data-link="b7-c22"]'));
    await waitFor(() => expect(document.getElementById("why").textContent).toContain("No transaction links this pair directly."));
    expect(main().querySelector('#edge-list [data-link="b7-c22"]').getAttribute("aria-pressed")).toBe("true");
    expect(main().querySelector(".graph .edge.on")).not.toBeNull();
  });

  it("copies a wallet whole with a click on it, in the text and on the map (contract C01)", async () => {
    const copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async t => { copied.push(t); } } });
    await boot();
    fireEvent.click(node("holders"));
    await opened("holders");
    await waitFor(() => expect(document.querySelector("#why .wallet-copy")).toBeTruthy());
    const wallet = document.querySelector("#why h4 .wallet-copy");
    expect(wallet.textContent).toBe("5Lf1…a9F3");
    fireEvent.click(wallet);
    await waitFor(() => expect(copied).toEqual(["5Lf1zPi9HEy3ydBbc436WtnAFgHdLARCiUnBcTvJa9F3"]));
    await waitFor(() => expect(wallet.getAttribute("aria-label")).toBe("5Lf1…a9F3, whole address copied"));
    /* A holder's window copies its own address. */
    fireEvent.click(main().querySelector('.graph .win.copyable[aria-label^="Pz8w…1kLs"]'));
    await waitFor(() => expect(copied.at(-1)).toBe("Pz8wdS9Xbr5U9wPYQ6DSfvRwxCsZoBZMsvCmTC51kLs"));
    /* Words that are not wallets stay text. */
    expect(document.querySelector("#why .reason .wallet-copy")).toBeNull();
  });
});

describe("the case in short", () => {
  /* CaseSimple left the stage (step 1): the case opens on 01. summary, the answer, with its levels and evidence.
     The signals (looks off / fine / can't check) and the timeline move into the summary in step 3. */
  it("opens on the answer: what is established, suspected and missing, each with its level, its evidence and a way to the module", async () => {
    await boot();
    expect(document.querySelector(".module-q").textContent).toBe("What is established, what is suspected, what is missing?");
    const levels = [...main().querySelectorAll(".sum-cols .label .st")].map(s => s.textContent);
    expect(levels.length).toBeGreaterThan(1);
    expect(main().querySelector(".sum-item button.ev")).toBeTruthy();
    /* The holder map is a node away, and the timeline of what the accounts said keeps its deleted capture. */
    fireEvent.click(node("holders"));
    await opened("holders");
    expect(main().querySelector("svg.graph")).toBeTruthy();
    fireEvent.click(node("social"));
    await opened("social");
    expect(main().textContent).toContain("\"dev wallet locked\"");
  });

  it("the summary is the answer: what looks off, the findings by level, what needs context and what is still to check", async () => {
    await boot();
    const off = await waitFor(() => {
      const el = main().querySelector('#case-signals [data-kind="off"]');
      expect(el).toBeTruthy();
      return el;
    });
    expect(off.querySelector(".label").textContent).toBe("Looks off · 2");
    expect(off.textContent).toContain("Linked wallets hold 18.4% of the supply");
    /* In reading order: off, the findings by level, context, still to check. What looks fine and the
       timeline are in the detailed PDF (step 9; report.test.js). */
    const order = ["#case-signals", ".sum-cols", '[data-kind="ctx"]', '[data-kind="na"]'].map(sel => main().querySelector(sel));
    order.reduce((a, b) => { expect(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy(); return b; });
    expect(main().querySelector('[data-kind="ok"], #case-timeline')).toBeNull();
    expect(main().textContent).not.toContain("Provider score");
    /* The answer never reads better than its proof: what security marks [~] is not "fine". */
    expect(main().querySelector('[data-kind="ctx"]').textContent).toContain("Liquidity: $96.3K, LP burned");
    /* What could not be checked is said once: the unverified off-chain check joins the gap that names it,
       and what social's partial read left out is listed here too. */
    const na = main().querySelector('[data-kind="na"]');
    expect(na.textContent).toContain("Any team allocation outside the token's own wallets.");
    expect(main().textContent).not.toContain("Off-chain allocations: Not verifiable");
    await waitFor(() => expect(na.textContent).toMatch(/not read07\. social: /));
    expect([...na.querySelectorAll(".gap")].every(g => ["open", "not read"].includes(g.textContent))).toBe(true);
    /* "why" opens the evidence and the way to the node that holds the detail. */
    const line = main().querySelector('[data-signal="group-0"]');
    fireEvent.click(within(line).getByText("why"));
    expect(line.querySelector(".sig-why button.ev")).toBeTruthy();
    expect(within(line).getByText("→ 03. holders").getAttribute("href")).toBe("#holders");
  });

  it("the overview says what the token is, in the rows that answer it; the rest is in the detailed PDF", async () => {
    await boot();
    fireEvent.click(node("overview"));
    await opened("overview");
    /* No findings (the answer has them) and no gaps (the answer lists them, said once). */
    expect(main().querySelector(".st.fact")).toBeNull();
    expect(main().textContent).not.toMatch(/Still to check|Pending|Findings so far/);
    expect([...main().querySelectorAll(".kv dt")].map(d => d.textContent)).toEqual(["Mint", "Created", "Market cap", "Liquidity", "Holders", "Deployer"]);
  });
});

describe("evidence drawer", () => {
  it("opens from an evidence id with a citation, and Escape returns focus", async () => {
    await boot();
    fireEvent.click(node("overview"));
    await opened("overview");
    const ev = main().querySelector('button.ev[data-ev="E-04"]');
    ev.focus();
    fireEvent.click(ev);
    /* It opens at once and says it is reading; then the evidence. Narrow (jsdom has no media queries), a dialog. */
    expect((await screen.findByRole("dialog")).textContent).toContain("Reading the evidence…");
    await waitFor(() => expect(screen.getByRole("dialog").textContent).toContain("pump.fun create, creator D3a9…7e2c"));
    const drawer = screen.getByRole("dialog");
    expect(drawer.getAttribute("aria-modal")).toBe("true");
    expect(document.getElementById("drawer-title").textContent).toBe("Evidence E-04 · transaction");
    expect(document.getElementById("cite-text").textContent)
      .toBe("E-04 · 2026-03-12 17:05 UTC · pump.fun create, creator D3a9…7e2c · tx 4kTq…9hZa · case 0142, read 2026-10-19");
    expect(drawer.textContent).toContain("Token overview");
    expect(document.activeElement.id).toBe("drawer-close");
    /* The line it proves keeps a mark while it is open. */
    expect(ev.closest("[data-ev-origin]")).toBeTruthy();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(ev);
    expect(document.querySelector("[data-ev-origin]")).toBeNull();
  });

  it("on a wide screen is a zone of the stage, not a modal: no backdrop, the module stays, the solid bracket is only here", async () => {
    const matchMedia = globalThis.matchMedia;
    globalThis.matchMedia = q => ({ matches: q === "(min-width: 1100px)", media: q, addEventListener() {}, removeEventListener() {} });
    try {
      await boot();
      fireEvent.click(node("overview"));
      await opened("overview");
      const ev = main().querySelector('button.ev[data-ev="E-04"]');
      fireEvent.click(ev);
      await waitFor(() => expect(document.getElementById("cite-text")).toBeTruthy());
      const drawer = document.getElementById("drawer");
      expect(drawer.closest(".room > .evidence")).toBeTruthy();
      expect(drawer.getAttribute("role")).toBeNull();
      expect(drawer.getAttribute("aria-modal")).toBeNull();
      expect(drawer.getAttribute("aria-labelledby")).toBe("drawer-title");
      expect(document.getElementById("drawer-back")).toBeNull();
      expect(document.getElementById("app").dataset.evidence).toBe("open");
      expect(ev.closest("[data-ev-origin]")).toBeTruthy();
      expect(main().contains(ev)).toBe(true);
      /* The mark's solid bracket frames the evidence; the stage only carries cut marks. */
      expect([...document.querySelectorAll(".bracketed:not(.cut)")]).toEqual([drawer]);
      fireEvent.keyDown(document, { key: "Escape" });
      expect(document.getElementById("drawer")).toBeNull();
      expect(document.getElementById("app").dataset.evidence).toBeUndefined();
      expect(document.activeElement).toBe(ev);
    } finally {
      globalThis.matchMedia = matchMedia;
    }
  });
});

describe("saved investigations", () => {
  it("rejects an empty note, saves a typed one as text, snapshots and shares without notes", async () => {
    await boot();
    fireEvent.click(node("cases"));
    await opened("cases");
    expect(head().textContent).toBe("Saved investigations");
    await waitFor(() => expect(main().querySelector("#note-form")).not.toBeNull());

    fireEvent.submit(main().querySelector("#note-form"));
    expect(await within(main()).findByRole("alert")).toHaveProperty("textContent", "Write something before saving the note.");

    const text = "<b>not markup</b> & a lead";
    fireEvent.change(main().querySelector("#note-text"), { target: { value: text } });
    fireEvent.submit(main().querySelector("#note-form"));
    await waitFor(() => expect([...main().querySelectorAll(".notes li")].some(li => li.textContent.includes(text))).toBe(true));
    expect(main().querySelector(".notes b")).toBeNull();
    expect(main().querySelector("#note-text").value).toBe("");
    expect(within(main()).queryByRole("alert")).toBeNull();

    fireEvent.click(main().querySelector("#snap-btn"));
    expect(main().querySelector("#snap-btn").textContent).toBe("Saving…");
    await waitFor(() => expect(main().querySelectorAll("#snap-pick option")).toHaveLength(2));
    expect(main().querySelector("#snap-pick").value).toBe("snap-2");

    fireEvent.click(main().querySelector("#share-btn"));
    await waitFor(() => expect(main().querySelector("#share-link")?.textContent).toBe("sniffer.example/case/0142?view=findings"));
    expect(main().textContent).not.toContain(text);
    fireEvent.click(main().querySelector("#share-close"));
    expect(main().querySelector("#note-form")).not.toBeNull();
  });
});

describe("watchlists", () => {
  it("adds, refuses duplicates, removes, and keeps the case bar's watch command in step", async () => {
    await boot();
    const watchBtn = document.getElementById("watch-btn");
    /* A stable label; the state is aria-pressed. */
    await waitFor(() => expect(watchBtn.getAttribute("aria-pressed")).toBe("true"));
    expect(label(watchBtn)).toBe("w watch $GRAIN · on");

    fireEvent.click(node("watchlists"));
    await opened("watchlists");
    const rows = () => main().querySelectorAll("tbody tr");
    await waitFor(() => expect(rows()).toHaveLength(4));

    fireEvent.change(main().querySelector("#watch-kind"), { target: { value: "account" } });
    expect([...main().querySelectorAll("#watch-rule option")].map(o => o.value)).toEqual(["username or bio changes", "posts about the mint", "new archive capture"]);
    fireEvent.change(main().querySelector("#watch-target"), { target: { value: "@graincoinsol" } });
    fireEvent.change(main().querySelector("#watch-rule"), { target: { value: "posts about the mint" } });
    fireEvent.submit(main().querySelector("#watch-form"));
    await waitFor(() => expect(rows()).toHaveLength(5));
    expect(main().querySelector("#watch-target").value).toBe("");

    fireEvent.change(main().querySelector("#watch-target"), { target: { value: "@graincoinsol" } });
    fireEvent.change(main().querySelector("#watch-rule"), { target: { value: "posts about the mint" } });
    fireEvent.submit(main().querySelector("#watch-form"));
    expect((await within(main()).findByRole("alert")).textContent).toBe("@graincoinsol already has that rule.");
    expect(main().querySelector("#watch-target").value).toBe("@graincoinsol");

    fireEvent.click(main().querySelector('[aria-label="Stop watching $GRAIN"]'));
    await waitFor(() => expect(rows()).toHaveLength(4));
    await waitFor(() => expect(watchBtn.getAttribute("aria-pressed")).toBe("false"));
    expect(label(watchBtn)).toBe("w watch $GRAIN · off");

    fireEvent.click(watchBtn);
    await waitFor(() => expect(watchBtn.getAttribute("aria-pressed")).toBe("true"));
    /* The MOTD reports the action's result. */
    await waitFor(() => expect(motd().textContent).toBe("WATCHING $GRAIN"));
    await waitFor(() => expect(rows()).toHaveLength(5));
  });

  it("marks alerts seen", async () => {
    await boot();
    fireEvent.click(node("watchlists"));
    await opened("watchlists");
    expect(head().textContent).toBe("Watchlists & alerts");
    await waitFor(() => expect(main().querySelector("#alerts-seen")).not.toBeNull());
    fireEvent.click(main().querySelector("#alerts-seen"));
    await waitFor(() => expect(main().querySelector(".mod-head").textContent).toContain("all seen"));
    expect(main().querySelector("#alerts-seen")).toBeNull();
  });
});

describe("spot the cluster", () => {
  it("is played on the gate: scores the picks, names the exchange trap, and opens the holder map", async () => {
    render(<App />);
    const card = id => document.querySelector(`#spot-cards [data-w="${id}"]`);
    const check = document.getElementById("spot-check");
    expect(check.disabled).toBe(true);
    for (const id of ["subj", "w2", "w3", "b7"]) fireEvent.click(card(id));
    expect(document.getElementById("spot-count").textContent).toBe("4 wallets picked.");
    expect(card("subj").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(check);
    const result = document.getElementById("spot-result");
    expect(result.hidden).toBe(false);
    expect(result.querySelector(".score").textContent).toBe("3 of 4 linked wallets found, 1 false positive.");
    expect(result.textContent).toContain("The exchange-funded pair is the classic trap");
    expect(card("w4").textContent).toContain("Linked · missed");
    fireEvent.click(card("d6"));
    expect(card("d6").getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(document.getElementById("spot-reset"));
    for (const id of ["subj", "w2", "w3", "w4"]) fireEvent.click(card(id));
    fireEvent.click(check);
    expect(result.querySelector(".score").textContent).toBe("4 of 4, no false positives. That is the whole group.");

    fireEvent.click(document.getElementById("spot-map"));
    await opened("holders");
    /* The stage paints on the node asked for, and the URL names it. */
    expect(head().textContent).toBe("03. Holder connections");
    expect(location.hash).toBe("#holders");
  });
});

describe("the gate's contract field", () => {
  /* Builds the case in the mock (which keeps its state per file), so it runs after the tests that read the cached case. */
  it("is the loader while the case is read, then opens the case on its summary (the mockup opens the example for any valid address)", async () => {
    render(<App />);
    expect(document.getElementById("gate-cat").dataset.mode).toBe("idle");
    fireEvent.submit(document.getElementById("gate-form"));
    /* The gate stays: the bait is gone, the cat hunts, a line says how far the reading is. */
    await waitFor(() => expect(document.getElementById("gate-hunt").textContent).toMatch(/^Reading .+ · \d of 9 modules read/));
    expect(document.getElementById("gate-cat").dataset.mode).toBe("hunt");
    expect(document.querySelector("#gate-cat figcaption").textContent).toBe("it ran off. I'll sniff it out.");
    expect(document.getElementById("gate-ca").disabled).toBe(true);
    expect(main()).toBeNull();
    /* The summary is the last module the mock finishes (3.7 s): the case opens on it. */
    await waitFor(() => expect(main()?.dataset.route).toBe("GET /cases/0142/modules/summary"), { timeout: 8000 });
    expect(document.querySelector(".gate")).toBeNull();
    /* The mock builds it on its own clock: the next test starts once this build is over. */
    await waitFor(() => expect(motd().textContent).toBe("9/9 READ · 1 PARTIAL"), { timeout: 5000 });
    /* The case's date is the one the API gives the new read, read again once the build ends. */
    await waitFor(() => expect(caseMeta().textContent).not.toContain("2026-10-19 14:22"));
    expect(caseMeta().querySelector(".read").textContent).toMatch(/^Read \d{4}-\d\d-\d\d \d\d:\d\d UTC$/);
    expect(document.getElementById("app").textContent).not.toMatch(/built/i);
  }, 10000);
});

describe("hero form", () => {
  it("refuses a bad mint and builds the case for a good one, without moving the frame", async () => {
    await boot();
    press("/");
    const input = document.getElementById("ca");
    expect(document.activeElement).toBe(input);
    expect(input.value).toBe("");
    /* What the mockup does with any address is said under the prompt. */
    expect(document.querySelector("#prompt-sheet .fine").textContent).toContain("any valid address builds case 0142");
    const go = document.querySelector("#ca-form button[type=submit]");

    fireEvent.change(input, { target: { value: "0OIl" } });
    fireEvent.submit(document.getElementById("ca-form"));
    expect(go.textContent).toBe("starting…");
    await waitFor(() => expect(document.getElementById("ca-error").hidden).toBe(false));
    expect(document.getElementById("ca-error").textContent).toContain("That is not a Solana address");

    fireEvent.change(input, { target: { value: "So11111111111111111111111111111111111111112" } });
    fireEvent.submit(document.getElementById("ca-form"));
    /* The prompt closes on its own once the case is asked for; the MOTD and the glyphs say the rest. */
    await waitFor(() => expect(motd().textContent).toMatch(/^READING · [■□]{9} \d\/9/));
    expect(document.getElementById("ca-form")).toBeNull();
    /* Dotted to the date's width: nothing after it moves when the date arrives. */
    expect(caseMeta().querySelector(".read").textContent).toBe("Read ····-··-·· ··:·· UTC");
    await waitFor(() => expect(node("social").querySelector(".glyph").dataset.status).toMatch(/queued|building/));
    expect(document.getElementById("motd-clock").textContent).toMatch(/^\d+:\d\d$/);
    await waitFor(() => expect(motd().textContent).toBe("9/9 READ · 1 PARTIAL"), { timeout: 5000 });
    expect(node("social").querySelector(".glyph").dataset.status).toBe("partial");
    expect(document.getElementById("motd-clock")).toBeNull();
    /* No node changed on its own during the build: the first one it could show, and it stayed there. */
    await opened("overview");
    expect(location.hash).toBe("#overview");
  }, 10000);
});

describe("guided tour", () => {
  it("plays, walks the modules, and stops when a module is picked by hand", async () => {
    await boot();
    const play = document.getElementById("tour-btn");
    const entries = history.length;
    act(() => { fireEvent.click(play); });
    expect(play.getAttribute("aria-pressed")).toBe("true");
    /* The tour walks the index's order: its count and the node's number agree. */
    expect(motd().textContent).toBe("TOUR 1/9 · 01. summary");
    await opened("summary");
    /* A walk, not a decision: the URL follows without adding to the history. */
    expect(location.hash).toBe("#summary");
    expect(history.length).toBe(entries);
    const line = document.getElementById("motd");
    // jsdom has no Web Audio: the tour runs on the page clock and says so
    await waitFor(() => expect(within(line).getByRole("button", { name: "m sound unavailable" })).toBeTruthy());

    fireEvent.click(within(line).getByRole("button", { name: "t pause" }));
    expect(motd().textContent).toBe("TOUR 1/9 · 01. summary · PAUSED");
    expect(play.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(within(line).getByRole("button", { name: "t resume" }));
    expect(play.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(node("overview"));
    expect(play.getAttribute("aria-pressed")).toBe("false");
    expect(motd().textContent).toBe("9/9 READ · 1 PARTIAL");
    await opened("overview");
  });
});

describe("the words", () => {
  it("a word a reader may not know says what it means, and the keys sheet lists them all", async () => {
    await boot();
    fireEvent.click(node("overview"));
    await opened("overview");
    const mint = [...main().querySelectorAll("dt dfn")].find(d => d.textContent === "Mint");
    expect(mint.getAttribute("title")).toMatch(/token's address/);
    press("?");
    const words = document.getElementById("keys-words");
    expect(words.textContent).toContain("Bonding curve");
    expect(words.textContent).toContain("LP");
    /* No API route is read out anywhere on the stage. */
    expect(document.getElementById("app").textContent).not.toContain("GET /cases/");
  });

});

describe("one of each in the frame", () => {
  it("names the brand, the case, its date, network, mode and mint once, with no pills and none of the retired layers", async () => {
    await boot();
    await waitFor(() => expect(document.querySelector("#case-bar h1").textContent).toBe("$GRAIN Grain"));
    const stage = document.getElementById("app");
    const text = frameText();
    expect(stage.querySelectorAll('[aria-label="Sniffer"]')).toHaveLength(1);
    expect(times(text, /sniffer/i)).toBe(0);
    expect(times(text, /demo/i)).toBe(1);
    expect(times(text, /solana/i)).toBe(1);
    expect(times(text, /mainnet/i)).toBe(1);
    expect(times(text, /7Gr4/)).toBe(1);
    /* The case's read date (the mock moves it when an earlier test rebuilt the case). */
    const date = caseMeta().querySelector(".read").textContent.match(/\d{4}-\d\d-\d\d/)[0];
    expect(times(text, new RegExp(date))).toBe(1);
    expect(times(text, /case 0142/i)).toBe(1);
    expect(times(text, /\$GRAIN/)).toBe(1); /* the ticker: the watch command names it to a screen reader only */
    expect(stage.querySelectorAll(".pill")).toHaveLength(0);
    expect(document.querySelectorAll("#wallet-bar").length).toBeLessThanOrEqual(1);
    for (const gone of ["#wallet-header", "header.nav", "footer", ".desk", ".sec-head", "#demo", "#case-simple", "#tour", "#build-log",
      ".app-foot", "#app-status", ".read-at", ".partial", ".legend-side", ".mascot"]) {
      expect(document.querySelector(gone), gone).toBeNull();
    }
    /* One live status line, one module announcement. */
    expect(document.querySelectorAll('#app [role="status"]')).toHaveLength(1);
    expect([...document.querySelectorAll("#app [aria-live]")].map(el => el.id)).toEqual(["module-status"]);
    expect(document.getElementById("module-status").textContent).toBe("Research summary loaded");
  });

  it("the question is the module's title: no view repeats the module's name in a heading of its own", async () => {
    await boot();
    expect(document.querySelector(".module-q").textContent).toBe(MODULES.find(m => m.id === "summary").answers);
    for (const m of MODULES) {
      fireEvent.click(node(m.id));
      await opened(m.id);
      expect([...main().querySelectorAll("h3")].map(h => h.textContent.trim()), m.id).not.toContain(m.name);
    }
  });

  it("frames the module: an inverted head, the meta line and the question, on every node", async () => {
    await boot();
    for (const n of ["summary", "overview", "holders", "security", "deployer", "funding", "social", "watchlists", "cases"]) {
      fireEvent.click(node(n));
      await opened(n);
      const mod = MODULES.find(m => m.id === n);
      const num = ["summary", "overview", "holders", "security", "deployer", "funding", "social"].indexOf(n);
      expect(head().textContent).toBe(num === -1 ? mod.name : `0${num + 1}. ${mod.name}`);
      expect(head().tagName).toBe("H2");
      expect(head().tabIndex).toBe(-1);
      expect(document.getElementById("module-meta")).toBeTruthy();
      expect(document.querySelector(".module-q").textContent).toBe(mod.answers);
    }
  });
});

describe("keyboard", () => {
  it("j / k walk the nodes without adding history or wrapping; numbers and g / G jump and do", async () => {
    await boot();
    const entries = history.length;
    press("j");
    await opened("overview");
    expect(location.hash).toBe("#overview");
    expect(head().textContent).toBe("02. Token overview");
    /* From outside the index, focus goes to the module's head. */
    expect(document.activeElement).toBe(head());
    press("j");
    await opened("holders");
    press("k");
    await opened("overview");
    expect(history.length).toBe(entries);

    press("5");
    await opened("deployer");
    expect(history.length).toBe(entries + 1);
    press("G");
    await opened("cases");
    expect(history.length).toBe(entries + 2);
    /* No wrap from the last node to the first. */
    press("j");
    await new Promise(r => setTimeout(r, 300));
    expect(location.hash).toBe("#cases");
    press("g");
    await opened("summary");
    press("k");
    await new Promise(r => setTimeout(r, 300));
    expect(location.hash).toBe("#summary");
  });

  it("never acts inside a field or with a modifier, and arrows outside the index leave the node alone", async () => {
    await boot();
    fireEvent.keyDown(document.body, { key: "j", ctrlKey: true });
    fireEvent.keyDown(document.body, { key: "j", metaKey: true });
    fireEvent.keyDown(document.body, { key: "j", altKey: true });
    head().focus();
    press("ArrowDown");
    press("End");
    press("/");
    const input = document.getElementById("ca");
    for (const key of ["j", "k", "3", "G", "e", "?", "l"]) fireEvent.keyDown(input, { key });
    await new Promise(r => setTimeout(r, 300));
    expect(location.hash).toBe("#summary");
    expect(document.getElementById("drawer")).toBeNull();
    expect(document.getElementById("sheet-keys")).toBeNull();
    expect(document.getElementById("sheet-log")).toBeNull();
    /* Escape still closes the prompt from inside it. */
    fireEvent.keyDown(input, { key: "Escape" });
    expect(document.getElementById("ca-form")).toBeNull();
  });

  it("arrows, Home and End walk the index while it has focus, one Tab stop", async () => {
    await boot();
    expect([...document.querySelectorAll("#case-index a")].filter(a => a.tabIndex === 0)).toEqual([node("summary")]);
    node("summary").focus();
    press("End");
    await opened("cases");
    expect(document.activeElement).toBe(node("cases"));
    press("ArrowDown");
    press("Home");
    await opened("summary");
    expect(document.activeElement).toBe(node("summary"));
    press("ArrowUp");
    expect(document.activeElement).toBe(node("summary"));
    /* j inside the index keeps focus in the index. */
    press("j");
    await opened("overview");
    expect(document.activeElement).toBe(node("overview"));
    expect([...document.querySelectorAll("#case-index a")].filter(a => a.tabIndex === 0)).toEqual([node("overview")]);
  });

  it("e opens the evidence of the line in focus, [ and ] step through the module's, Escape returns to the line", async () => {
    await boot();
    press("6");
    await opened("funding");
    const ids = [...main().querySelectorAll("button.ev")];
    expect(ids.length).toBeGreaterThan(2);
    ids[1].focus();
    press("e");
    await waitFor(() => expect(document.getElementById("drawer-title").textContent).toMatch(new RegExp(`^Evidence ${ids[1].dataset.ev}`)));
    expect(document.activeElement.id).toBe("drawer-close");
    press("]");
    await waitFor(() => expect(document.getElementById("drawer-title").textContent).toMatch(new RegExp(`^Evidence ${ids[2].dataset.ev}`)));
    press("[");
    press("[");
    await waitFor(() => expect(document.getElementById("drawer-title").textContent).toMatch(new RegExp(`^Evidence ${ids[0].dataset.ev}`)));
    press("Escape");
    expect(document.getElementById("drawer")).toBeNull();
    expect(document.activeElement).toBe(ids[0]);

    /* With nothing in focus inside the module, e opens its first evidence. */
    head().focus();
    press("e");
    await waitFor(() => expect(document.getElementById("drawer-title").textContent).toMatch(new RegExp(`^Evidence ${ids[0].dataset.ev}`)));
    press("Escape");
  });

  it("Escape closes what is on top: the sheet, the prompt, the evidence, then the tour", async () => {
    /* Wide, the evidence is a zone of the stage, so the prompt and a sheet can open over it. */
    const matchMedia = globalThis.matchMedia;
    globalThis.matchMedia = wide;
    try {
      await boot();
      /* A sheet opened from the MOTD's command over the evidence, then the prompt over it. The prompt takes
         the MOTD's line, so no sheet opens from there while it is open. */
      press("e");
      await waitFor(() => expect(document.getElementById("drawer")).toBeTruthy());
      fireEvent.click(document.getElementById("keys-btn"));
      expect(document.getElementById("sheet-keys")).toBeTruthy();
      press("Escape");
      expect(document.getElementById("sheet-keys")).toBeNull();
      expect(document.getElementById("drawer")).toBeTruthy();
      press("/");
      expect(document.getElementById("ca-form")).toBeTruthy();
      press("Escape");
      expect(document.getElementById("ca-form")).toBeNull();
      expect(document.getElementById("drawer")).toBeTruthy();
      press("Escape");
      expect(document.getElementById("drawer")).toBeNull();

      /* The prompt over the evidence, over the tour. */
      press("t");
      await opened("summary");
      expect(motd().textContent).toMatch(/^TOUR 1\/9/);
      press("e");
      await waitFor(() => expect(document.getElementById("drawer")).toBeTruthy());
      press("/");
      expect(document.getElementById("ca-form")).toBeTruthy();
      press("Escape");
      expect(document.getElementById("ca-form")).toBeNull();
      expect(document.getElementById("drawer")).toBeTruthy();
      press("Escape");
      expect(document.getElementById("drawer")).toBeNull();
      expect(motd().textContent).toMatch(/^TOUR/);
      press("Escape");
      expect(motd().textContent).toBe("9/9 READ · 1 PARTIAL");
      expect(document.getElementById("tour-btn").getAttribute("aria-pressed")).toBe("false");
    } finally {
      globalThis.matchMedia = matchMedia;
    }
  });

  it("narrow, the evidence is a dialog: the stage under it keeps still, only [ ] and Escape act", async () => {
    await boot();
    press("e");
    await waitFor(() => expect(document.getElementById("drawer").getAttribute("aria-modal")).toBe("true"));
    const first = document.getElementById("drawer-title").textContent;
    press("j");
    press("/");
    press("2");
    expect(location.hash).toBe("#summary");
    expect(document.getElementById("ca-form")).toBeNull();
    expect(document.getElementById("drawer")).toBeTruthy();
    press("]");
    await waitFor(() => expect(document.getElementById("drawer-title").textContent).not.toBe(first));
    press("Escape");
    expect(document.getElementById("drawer")).toBeNull();
  });

  it("a held key repeats a walk, never an action; [ and ] typed with Option or AltGr still step", async () => {
    const matchMedia = globalThis.matchMedia;
    globalThis.matchMedia = wide;
    try {
      await boot();
      const watchBtn = document.getElementById("watch-btn");
      const before = watchBtn.getAttribute("aria-pressed");
      press("w", { repeat: true });
      press("w", { repeat: true });
      expect(watchBtn.getAttribute("aria-pressed")).toBe(before);
      press("j");
      press("j", { repeat: true });
      expect(location.hash).toBe("#holders");
      await opened("holders");
      press("e");
      await waitFor(() => expect(document.getElementById("drawer")).toBeTruthy());
      const first = document.getElementById("drawer-title").textContent;
      press("]", { altKey: true });
      await waitFor(() => expect(document.getElementById("drawer-title").textContent).not.toBe(first));
      /* Ctrl and Meta still never reach a shortcut. */
      press("j", { ctrlKey: true });
      expect(location.hash).toBe("#holders");
    } finally {
      globalThis.matchMedia = matchMedia;
    }
  });

  it("] with no evidence open opens the module's first; a key that cannot act says why on the MOTD's line", async () => {
    await boot();
    const first = main().querySelector("button.ev");
    press("]");
    await waitFor(() => expect(document.getElementById("drawer-title").textContent).toMatch(new RegExp(`^Evidence ${first.dataset.ev}`)));
    press("Escape");
    press("m");
    expect(motd().textContent).toBe("M IS THE TOUR'S SOUND · T STARTS THE TOUR");
  });

  it("? opens the keys, the glyphs and the evidence levels; the shortcuts can be turned off, and stay off", async () => {
    await boot();
    press("?");
    const sheet = document.getElementById("sheet-keys");
    expect(document.activeElement).toBe(sheet);
    expect(sheet.textContent).toContain("next / previous node");
    /* A read node draws no glyph, and the sheet says so before the four that are drawn. */
    expect(sheet.querySelectorAll(".glyphs li")).toHaveLength(5);
    expect(sheet.querySelector(".glyphs li").textContent).toContain("read: no mark");
    expect(sheet.querySelectorAll(".levels li").length).toBeGreaterThan(0);
    expect(sheet.textContent).toContain("Sniffer does not give financial advice or trading recommendations.");
    const toggle = document.getElementById("keys-switch");
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(localStorage.getItem("tl-keys")).toBe("off");
    /* Escape is not a character key: it still closes the sheet. */
    press("Escape");
    expect(document.getElementById("sheet-keys")).toBeNull();
    press("j");
    press("?");
    await new Promise(r => setTimeout(r, 300));
    expect(location.hash).toBe("#summary");
    expect(document.getElementById("sheet-keys")).toBeNull();
  });

  it("y copies the mint and the MOTD says so; l opens the build log", async () => {
    const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    const copied = [];
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async t => { copied.push(t); } } });
    try {
      await boot();
      press("y");
      await waitFor(() => expect(motd().textContent).toBe("COPIED · 7Gr4…pump"));
      expect(copied).toEqual(["7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump"]);
      /* The action's line stays until the next one: a new node clears it. */
      press("j");
      await opened("overview");
      expect(motd().textContent).toBe("9/9 READ · 1 PARTIAL");
      press("l");
      expect(document.getElementById("sheet-log").textContent).toContain("Nothing was built in this visit");
      press("Escape");
      expect(document.getElementById("sheet-log")).toBeNull();
    } finally {
      if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
      else delete navigator.clipboard;
    }
  });

  it("the skip link is the first stop and goes to the module's head", async () => {
    await boot();
    const skip = document.querySelector("#app a.skip");
    expect(document.getElementById("app").querySelector("a, button, input, [tabindex='0']")).toBe(skip);
    expect(skip.textContent).toBe("Skip to module");
    fireEvent.click(skip);
    expect(document.activeElement).toBe(head());
  });
});

describe("the URL is the thread's address", () => {
  it("a click is a decision (Back returns to it), an edited hash moves the node, and the stage never stores one", async () => {
    await boot();
    const entries = history.length;
    fireEvent.click(node("security"));
    await opened("security");
    expect(history.length).toBe(entries + 1);
    expect(location.hash).toBe("#security");

    location.hash = "#funding";
    await opened("funding");
    expect(head().textContent).toBe("06. Funding trace");
    expect(document.activeElement).toBe(head());

    history.back();
    await opened("security");
    expect(head().textContent).toBe("04. Token security");
  });

  it("without a hash the example opens on its answer, whatever an earlier visit stored", async () => {
    localStorage.setItem("tl-mod", "cases");
    history.replaceState(null, "", "/?case=0142");
    render(<App />);
    await opened("summary");
    expect(location.hash).toBe("#summary");
  });

  it("a deep link stays where it points: nothing that arrives later moves the reader to another node", async () => {
    history.replaceState(null, "", "/?case=0142#deployer");
    render(<App />);
    await opened("deployer");
    await new Promise(r => setTimeout(r, 1500));
    expect(location.hash).toBe("#deployer");
    expect(head().textContent).toBe("05. Deployer research");
  });

  it("a reload opens the same node", async () => {
    const page = await boot();
    press("j");
    press("j");
    await opened("holders");
    expect(location.hash).toBe("#holders");
    page.unmount();
    render(<App />);
    await opened("holders");
    expect(head().textContent).toBe("03. Holder connections");
  });
});

describe("more of the references (step 7)", () => {
  it("frames the answer's banner in a reticle, with its meta line as the bottom-left word", async () => {
    await boot();
    const reticle = document.querySelector("#module .reticle");
    expect(reticle.querySelector("pre.banner")).toBeTruthy();
    /* The sources are said once: in the reticle's word, which is still the module's meta line. */
    expect(reticle.querySelector("#module-meta").textContent).toBe("Sources derived from 02.–07.");
    expect(document.querySelectorAll("#module-meta")).toHaveLength(1);
    /* What the bar and the head already say (the case, the answer) is not said again; the count, without brackets. */
    expect(reticle.querySelectorAll(".t-tl, .t-tr")).toHaveLength(0);
    expect(reticle.querySelector(".t-br").textContent).toBe("7 findings");
    /* Another node keeps its head and meta line, with no reticle. */
    fireEvent.click(node("holders"));
    await opened("holders");
    expect(document.querySelector("#module .reticle")).toBeNull();
    expect(document.getElementById("module-meta").closest(".reticle")).toBeNull();
  });


  it("draws the pulled thread from the line it proves to the evidence, in its level's shape", async () => {
    const matchMedia = globalThis.matchMedia;
    const rect = Element.prototype.getBoundingClientRect;
    globalThis.matchMedia = wide;
    const box = (left, top, width, height) => ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON() {} });
    try {
      await boot();
      const ev = main().querySelector('.panel[data-level="fact"] button.ev');
      let target = ev;
      fireEvent.click(ev);
      await waitFor(() => expect(document.getElementById("cite-text")).toBeTruthy());
      /* jsdom has no layout: the stage, the column, the line and the box are placed by hand. */
      Element.prototype.getBoundingClientRect = function place() {
        if (this.id === "app") return box(0, 0, 1400, 900);
        if (this.id === "module") return box(270, 100, 690, 760);
        if (this.id === "drawer") return box(1000, 80, 380, 300);
        if (this === target) return box(500, 590, 50, 20);
        if (this.hasAttribute?.("data-ev-origin")) return box(280, 560, 640, 80);
        /* The line's panel: the thread leaves from its edge. */
        if (this.matches?.(".panel") && this.contains(target)) return box(270, 520, 670, 300);
        return rect.call(this);
      };
      fireEvent(window, new Event("resize"));
      await waitFor(() => expect(document.querySelector("#app > svg.thread path")).toBeTruthy());
      const svg = document.querySelector("#app > svg.thread");
      expect(svg.getAttribute("aria-hidden")).toBe("true");
      /* Out of the line's right edge, across the margin, up and into the box's head. */
      expect(svg.querySelector("path").getAttribute("d")).toBe("M945 600 H973 V99 H1000");
      expect(svg.querySelector("path").getAttribute("stroke-dasharray")).toBeNull();
      expect(svg.querySelector("text").textContent).toBe(`fact · ${ev.dataset.ev}`);
      /* Scrolled out of the column, the line's thread steps back; in view again, it is back. */
      const placed = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function away() { return this === target ? box(500, 20, 50, 20) : placed.call(this); };
      fireEvent.scroll(document.getElementById("module"));
      await waitFor(() => expect(document.querySelector("svg.thread")).toBeNull());
      Element.prototype.getBoundingClientRect = placed;
      fireEvent.scroll(document.getElementById("module"));
      await waitFor(() => expect(document.querySelector("svg.thread path")).toBeTruthy());
      /* The thread takes its line's level: an indication is dashed and says so. (The example case cites no
         evidence from an indication's line, so the block is relabelled here.) */
      const panel = target.closest(".panel");
      panel.dataset.level = "indication";
      fireEvent.scroll(document.getElementById("module"));
      await waitFor(() => expect(document.querySelector("svg.thread text")?.textContent).toBe(`indication · ${target.dataset.ev}`));
      expect(document.querySelector("svg.thread path").getAttribute("stroke-dasharray")).toBe("7 5");
      panel.dataset.level = "fact";
      /* Closed, the thread goes with it. */
      fireEvent.keyDown(document, { key: "Escape" });
      await waitFor(() => expect(document.querySelector("svg.thread")).toBeNull());
    } finally {
      Element.prototype.getBoundingClientRect = rect;
      globalThis.matchMedia = matchMedia;
    }
  });

  it("draws no thread below 1100 px, where the evidence is a dialog over the stage", async () => {
    await boot();
    fireEvent.click(main().querySelector("button.ev"));
    await waitFor(() => expect(document.getElementById("cite-text")).toBeTruthy());
    expect(document.getElementById("drawer").getAttribute("role")).toBe("dialog");
    expect(document.querySelector("svg.thread")).toBeNull();
  });

  it("opens on a MUD's login: the scene across the tube, then one sentence and one prompt", () => {
    render(<App />);
    const gate = document.querySelector(".gate");
    const art = gate.querySelector(".scene-art");
    expect(art.querySelector("#mark")).toBeTruthy();
    /* The cat says nothing while it waits: the prompt asks for the contract (it speaks once a case is asked for). */
    expect(art.querySelector("#gate-cat svg")).toBeTruthy();
    expect(art.querySelector("#gate-cat figcaption")).toBeNull();
    expect(art.querySelector("h1 #mark").getAttribute("aria-label")).toBe("Sniffer");
    /* The art is drawing: no words set in it (step 8 says each thing once, under the scene and at the foot). */
    expect(art.querySelectorAll(".tg")).toHaveLength(0);
    expect(gate.querySelector(".scene-ground").getAttribute("aria-hidden")).toBe("true");
    /* Then the sentence and the prompt, in that order, and what is true now beside the other ways in. */
    const pitch = document.getElementById("gate-pitch"), form = document.getElementById("gate-form");
    expect(pitch.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.getElementById("gate-note").textContent).toBe("demo · fictional data");
  });
});

describe("clean (step 8)", () => {
  it("says each thing once and never explains the page to its reader", async () => {
    render(<App />);
    const gate = document.querySelector(".gate");
    /* The first screen: no entry line, no system lines, and the product's limits are said at the foot. */
    expect(gate.querySelector(".enter-line, #gate-sys, .scene-heads")).toBeNull();
    expect(gate.textContent).not.toMatch(/read-only|no advice|not trading/i);
    expect(document.querySelector("footer .legal").textContent).toContain("does not give financial advice");
    /* Below it: the rules in a line each, the game without its manual, and no changelog. */
    expect([...document.querySelectorAll("#principles .rules li")].map(li => li.textContent)).toEqual(
      ["Every link has a reason.", "Facts, indications, hypotheses.", "Gaps stay visible.", "No verdicts, no buy signals."]);
    expect(document.querySelector("#spot .sec-head").textContent).not.toContain("Pick the wallets");
    expect(document.getElementById("changelog")).toBeNull();
    fireEvent.click(document.getElementById("enter-example"));
    await opened("summary");
    /* The case: no entry line and no cat beside the index; the summary's own disclaimer is the foot's. */
    expect(document.querySelector("#app .enter, #side-cat")).toBeNull();
    expect(main().textContent).not.toContain("No score and no recommendation");
    expect(document.querySelector("#motd .sys-sep").textContent).toContain("no advice");
  });

  it("reads the answer as its findings: what a finding means opens on demand", async () => {
    await boot();
    const item = main().querySelector(".sum-cols .sum-item");
    expect(item.querySelector(".why2")).toBeNull();
    const why = item.querySelector("button.sum-why");
    expect(why.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(why);
    expect(item.querySelector(".why2").textContent).toContain("a fifth of supply");
    expect(why.textContent).toBe("hide");
    fireEvent.click(why);
    expect(item.querySelector(".why2")).toBeNull();
  });

  it("draws every key as a key and keeps the brackets for the evidence", async () => {
    await boot();
    const keys = [...document.querySelectorAll("#app kbd.key")].map(k => k.textContent);
    expect(keys).toEqual(expect.arrayContaining(["w", "x", "t", "/", "l", "?"]));
    /* No key in brackets anywhere on the frame; an evidence id keeps its own. */
    expect(frameText()).not.toMatch(/\[[a-z?/]{1,5}\]/);
    fireEvent.click(main().querySelector("button.ev"));
    await waitFor(() => expect(document.getElementById("cite-text")).toBeTruthy());
    expect(document.querySelector("#drawer-close kbd.key").textContent).toBe("esc");
    expect(document.querySelector("#cite-copy kbd.key").textContent).toBe("c");
  });
});

describe("the fundamental case and the detailed PDF (step 9)", () => {
  it("keeps on screen what answers each node's question", async () => {
    await boot();
    fireEvent.click(node("security"));
    await opened("security");
    /* A check in one line: its mark, its name, its result; what it means is in the PDF. */
    expect(main().querySelectorAll(".check").length).toBeGreaterThan(4);
    expect(main().querySelector(".check .exp, .check .src, .legend")).toBeNull();
    fireEvent.click(node("deployer"));
    await opened("deployer");
    expect(main().querySelector("table.term")).toBeNull();
    expect(main().textContent).toContain("Pattern across launches");
    expect(main().textContent).not.toContain("GRAIN's creation");
    fireEvent.click(node("social"));
    await opened("social");
    expect(main().textContent).toContain("Posts against onchain events");
    expect(main().textContent).not.toContain("Dates are the first capture");
    expect(document.getElementById("export-btn").textContent).toContain("detailed pdf");
  });
});
