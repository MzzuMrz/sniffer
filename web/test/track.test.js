/* Counting what people do, without knowing who they are (lib/track.js, C32): nothing on the mock, a
   batch with a random visit id and a closed list of names on the API, no cookie and no storage. */
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("../src/contract.js");
});

async function withApi(recordEvents) {
  vi.doMock("../src/contract.js", async importOriginal => ({ ...(await importOriginal()), api: { recordEvents } }));
  return import("../src/lib/track.js");
}

describe("tracking", () => {
  it("sends a batch with a random visit id and the mode; no cookie, no storage", async () => {
    const sent = [];
    const { track, trackState, setTrackMode } = await withApi(async (body, options) => { sent.push({ body, options }); return { ok: true }; });
    const cookie = document.cookie;
    const stored = localStorage.length;
    setTrackMode(() => "demo");
    track("gate_viewed");
    track("module_opened", { module: "holders" });
    trackState.flush();
    expect(sent).toHaveLength(1);
    expect(sent[0].body.visit).toMatch(/^[a-z0-9]{16,32}$/);
    expect(sent[0].body).toMatchObject({ mode: "demo", events: [{ name: "gate_viewed" }, { name: "module_opened", props: { module: "holders" } }] });
    expect(document.cookie).toBe(cookie);
    expect(localStorage.length).toBe(stored);
  });

  it("leaving the page sends what is queued as a beacon", async () => {
    const sent = [];
    const { track } = await withApi(async (body, options) => { sent.push(options); return { ok: true }; });
    track("case_opened");
    dispatchEvent(new Event("pagehide"));
    expect(sent).toEqual([{ beacon: true }]);
  });

  it("does nothing where the API has no events route (the mock)", async () => {
    vi.doMock("../src/contract.js", async importOriginal => ({ ...(await importOriginal()), api: {} }));
    const { track, trackState } = await import("../src/lib/track.js");
    track("gate_viewed");
    expect(trackState.queued()).toEqual([]);
  });
});
