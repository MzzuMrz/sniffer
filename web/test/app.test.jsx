/* End-to-end flows through the real mock API (with its simulated latency), rendered in jsdom.
   The mock keeps state per test file, so tests that add notes or watches account for earlier ones. */
import { beforeEach, describe, expect, it } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App.jsx";

const main = () => document.getElementById("app-main");
const tab = id => document.getElementById(`tab-${id}`);

/** Waits until the module's own route shows in the read-at footer, i.e. its payload has rendered. */
async function opened(id) {
  await waitFor(() => expect(main().querySelector(".read-at code")?.textContent).toBe(`GET /cases/0142/modules/${id}`), { timeout: 2000 });
}

/** Renders the page, goes past the gate into the example case, and waits for its overview. */
async function boot() {
  render(<App />);
  fireEvent.click(document.getElementById("enter-example"));
  await opened("overview");
}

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
    expect(gate.textContent).toContain("Solana · pump.fun · research, not trading");
    expect(document.getElementById("gate-ca")).toBeTruthy();
    expect(gate.querySelector(".gate-act").classList.contains("reveal")).toBe(false);
    expect(document.getElementById("enter-example").textContent).toBe("[ see an example case ]");
    fireEvent.click(document.getElementById("enter-example"));
    await opened("overview");
    expect(document.getElementById("ca-form")).toBeTruthy();
  });


  it("a link to a case module skips the gate", async () => {
    history.replaceState(null, "", "/#security");
    render(<App />);
    await opened("security");
    expect(document.getElementById("gate-ca")).toBeNull();
  });
});

describe("case shell", () => {
  it("boots on the overview with its read date, sources and status", async () => {
    await boot();
    expect(within(main()).getByRole("heading", { level: 3 }).textContent).toBe("Grain $GRAIN");
    expect(main().querySelector(".read-at").textContent).toContain("read 2026-10-19 14:22 UTC");
    expect(main().querySelector(".read-at").textContent).toContain("sources: solana-rpc, metaplex, market-aggregator");
    expect(tab("overview").getAttribute("aria-selected")).toBe("true");
    expect(tab("holders").tabIndex).toBe(-1);
    expect(tab("social").querySelector(".c").dataset.status).toBe("partial");
  });

  it("opens the module named in the URL hash, then remembers the last one", async () => {
    history.replaceState(null, "", "/#funding");
    render(<App />);
    await opened("funding");
    expect(localStorage.getItem("tl-mod")).toBe("funding");
  });

  it("switches modules from the nav, by click and by arrow keys", async () => {
    await boot();
    fireEvent.click(tab("security"));
    await opened("security");
    expect(main().querySelectorAll(".check")).toHaveLength(8);
    fireEvent.keyDown(tab("security"), { key: "ArrowDown" });
    await opened("deployer");
    expect(document.activeElement).toBe(tab("deployer"));
  });

  it("marks a partial module and lists what it could not read", async () => {
    await boot();
    fireEvent.click(tab("social"));
    await opened("social");
    const banner = main().querySelector(".partial");
    expect(banner.textContent).toContain("archive-today did not answer on this read");
    expect(main().querySelector(".read-at").textContent).toContain("status: partial");
  });

  it("explains a holder link and switches it from the edge list", async () => {
    await boot();
    fireEvent.click(tab("holders"));
    await opened("holders");
    await waitFor(() => expect(document.getElementById("why").textContent).toContain("GET /cases/0142/links/f-subj"));
    fireEvent.click(main().querySelector('#edge-list [data-link="b7-c22"]'));
    await waitFor(() => expect(document.getElementById("why").textContent).toContain("no transaction links this pair directly"));
    expect(main().querySelector('#edge-list [data-link="b7-c22"]').getAttribute("aria-pressed")).toBe("true");
    expect(main().querySelector(".graph .edge.on")).not.toBeNull();
  });
});

describe("the case in short", () => {
  it("says what looks off, what looks fine and what cannot be checked, each line with its level and a way to the module", async () => {
    await boot();
    const simple = await waitFor(() => {
      const el = document.getElementById("simple-signals");
      expect(el).toBeTruthy();
      return el;
    });
    const off = simple.querySelector('[data-kind="off"]');
    expect(off.querySelector(".label").textContent).toBe("Looks off · 2");
    expect(off.textContent).toContain("Linked wallets hold 18.4% of the supply");
    expect(simple.querySelector('[data-kind="ok"]').textContent).toContain("Mint authority: Revoked");
    expect(simple.querySelector('[data-kind="na"]').textContent).toContain("Off-chain allocations: Not verifiable");
    expect(simple.textContent).not.toContain("Provider score");
    /* The case's findings keep their level. */
    expect(document.querySelectorAll("#simple-findings .st.hypothesis").length).toBe(2);
    /* "why" opens the evidence and the way to the module. */
    const line = simple.querySelector('[data-signal="group-0"]');
    fireEvent.click(within(line).getByText("why"));
    expect(line.querySelector(".sig-why button.ev")).toBeTruthy();
    fireEvent.click(within(line).getByText("Go deeper: Holder connections →"));
    await opened("holders");
  });

  it("has the holder map and a timeline in tabs, by click and by arrow keys", async () => {
    await boot();
    await waitFor(() => expect(document.getElementById("simple-tab-map")).toBeTruthy());
    fireEvent.click(document.getElementById("simple-tab-map"));
    expect(document.querySelector("#simple-map svg.graph")).toBeTruthy();
    fireEvent.keyDown(document.getElementById("simple-tab-map"), { key: "ArrowRight" });
    expect(document.getElementById("simple-tab-timeline").getAttribute("aria-selected")).toBe("true");
    const items = document.querySelectorAll("#simple-timeline li");
    expect(items.length).toBe(6);
    expect(document.querySelector("#simple-timeline s").textContent).toBe("\"dev wallet locked\"");
  });
});

describe("evidence drawer", () => {
  it("opens from an evidence id with a citation, and Escape returns focus", async () => {
    await boot();
    const ev = main().querySelector('button.ev[data-ev="E-04"]');
    ev.focus();
    fireEvent.click(ev);
    /* It opens at once and says it is reading; then the evidence. */
    expect((await screen.findByRole("dialog")).textContent).toContain("Reading the evidence…");
    await waitFor(() => expect(screen.getByRole("dialog").textContent).toContain("pump.fun create, creator D3a9…7e2c"));
    const drawer = screen.getByRole("dialog");
    expect(document.getElementById("cite-text").textContent)
      .toBe("E-04 · 2026-03-12 17:05 UTC · pump.fun create, creator D3a9…7e2c · tx 4kTq…9hZa · case 0142, read 2026-10-19");
    expect(drawer.textContent).toContain("Token overview");
    expect(document.activeElement.id).toBe("drawer-close");
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(ev);
  });
});

describe("saved investigations", () => {
  it("rejects an empty note, saves a typed one as text, snapshots and shares without notes", async () => {
    await boot();
    fireEvent.click(tab("cases"));
    await opened("cases");
    await waitFor(() => expect(main().querySelector("#note-form")).not.toBeNull());

    fireEvent.submit(main().querySelector("#note-form"));
    expect(await within(main()).findByRole("alert")).toHaveProperty("textContent", "Write something before saving the note.");

    const text = "<b>not markup</b> & a lead";
    fireEvent.change(main().querySelector("#note-text"), { target: { value: text } });
    fireEvent.submit(main().querySelector("#note-form"));
    await waitFor(() => expect([...main().querySelectorAll(".list li")].some(li => li.textContent.includes(text))).toBe(true));
    expect(main().querySelector(".list b")).toBeNull();
    expect(main().querySelector("#note-text").value).toBe("");
    expect(within(main()).queryByRole("alert")).toBeNull();

    fireEvent.click(main().querySelector("#snap-btn"));
    expect(main().querySelector("#snap-btn").textContent).toBe("Saving…");
    await waitFor(() => expect(main().querySelectorAll("#snap-pick option")).toHaveLength(2));
    expect(main().querySelector("#snap-pick").value).toBe("snap-2");

    fireEvent.click(main().querySelector("#share-btn"));
    await waitFor(() => expect(main().querySelector("#share-link")?.textContent).toBe("threadline.example/case/0142?view=findings"));
    expect(main().textContent).not.toContain(text);
    fireEvent.click(main().querySelector("#share-close"));
    expect(main().querySelector("#note-form")).not.toBeNull();
  });
});

describe("watchlists", () => {
  it("adds, refuses duplicates, removes, and keeps the app bar button in step", async () => {
    await boot();
    const watchBtn = document.getElementById("watch-btn");
    await waitFor(() => expect(watchBtn.textContent).toBe("[x] Watching"));

    fireEvent.click(tab("watchlists"));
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
    await waitFor(() => expect(watchBtn.textContent).toBe("[+] Watch token"));

    fireEvent.click(watchBtn);
    await waitFor(() => expect(watchBtn.textContent).toBe("[x] Watching"));
    await waitFor(() => expect(rows()).toHaveLength(5));
  });

  it("marks alerts seen", async () => {
    await boot();
    fireEvent.click(tab("watchlists"));
    await opened("watchlists");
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
  });
});

describe("the gate's contract field", () => {
  /* Builds the case in the mock (which keeps its state per file), so it runs after the tests that read the cached case. */
  it("opens the case (the mockup opens the example for any valid address)", async () => {
    render(<App />);
    fireEvent.submit(document.getElementById("gate-form"));
    await opened("overview");
    expect(document.querySelector(".gate")).toBeNull();
    /* The mock builds it on its own clock: the next test starts once this build is over. */
    await waitFor(() => expect(document.getElementById("app-status").textContent).toMatch(/^Case built .* UTC · Solana mainnet$/), { timeout: 5000 });
  }, 10000);
});

describe("hero form", () => {
  it("refuses a bad mint and builds the case for a good one", async () => {
    await boot();
    const input = document.getElementById("ca");
    const go = document.querySelector("#ca-form button[type=submit]");

    fireEvent.change(input, { target: { value: "0OIl" } });
    fireEvent.submit(document.getElementById("ca-form"));
    expect(go.textContent).toBe("Starting…");
    await waitFor(() => expect(document.getElementById("ca-error").hidden).toBe(false));
    expect(document.getElementById("ca-error").textContent).toContain("That is not a Solana address");

    fireEvent.change(input, { target: { value: "So11111111111111111111111111111111111111112" } });
    fireEvent.submit(document.getElementById("ca-form"));
    await waitFor(() => expect(document.getElementById("app-status").textContent).toBe("Building the case · modules open as they finish"));
    expect(document.getElementById("ca-error").hidden).toBe(true);
    expect(document.getElementById("app-ca").textContent).toContain("demo builds case 0142 for any valid mint");
    await waitFor(() => expect(tab("social").querySelector(".c").textContent).toMatch(/queued|building/));
    await waitFor(() => expect(document.getElementById("app-status").textContent).toMatch(/^Case built .* UTC · Solana mainnet$/), { timeout: 5000 });
    expect(tab("social").querySelector(".c").textContent).toBe("partial");
    await opened("overview");
  }, 10000);
});

describe("guided tour", () => {
  it("plays, walks the modules, and stops when a module is picked by hand", async () => {
    await boot();
    const play = document.getElementById("tour-btn");
    act(() => { fireEvent.click(play); });
    expect(document.getElementById("tour").hidden).toBe(false);
    expect(play.textContent).toBe("[>] Restart tour");
    expect(document.getElementById("app").classList.contains("touring")).toBe(true);
    expect(document.getElementById("tour-title").textContent).toBe("Read the token.");
    // jsdom has no Web Audio: the tour runs on the page clock and says so
    await waitFor(() => expect(document.getElementById("tour-mute").textContent).toBe("Sound: unavailable"));

    fireEvent.click(document.getElementById("tour-pause"));
    expect(document.getElementById("tour-pause").textContent).toBe("Resume");
    expect(document.getElementById("app").classList.contains("paused")).toBe(true);
    fireEvent.click(document.getElementById("tour-pause"));

    fireEvent.click(tab("summary"));
    expect(document.getElementById("tour").hidden).toBe(true);
    expect(play.textContent).toBe("[>] Play tour");
    await opened("summary");
  });
});
