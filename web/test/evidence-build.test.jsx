import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
const pending = vi.hoisted(() => ({ calls: [], resolve: [] }));
vi.mock("../src/contract.js", () => ({ api: { DEMO_CASE: "demo", getEvidence: (...args) => {
  pending.calls.push(args);
  return new Promise(resolve => pending.resolve.push(resolve));
} } }));
import { EvidenceProvider, useEvidence } from "../src/components/Evidence.jsx";
function Open() { const e = useEvidence(); return <button onClick={() => e.open("E-16")}>Inspect transfer</button>; }
it("pins the evidence drawer and ignores an older build's late answer after a refresh", async () => {
  const view = render(<EvidenceProvider caseId="fud" buildId="first"><Open /></EvidenceProvider>);
  fireEvent.click(screen.getByText("Inspect transfer"));
  expect(pending.calls[0]).toEqual(["fud", "E-16", { buildId: "first" }]);
  view.rerender(<EvidenceProvider caseId="fud" buildId="second"><Open /></EvidenceProvider>);
  fireEvent.click(screen.getByText("Inspect transfer"));
  const reply = text => ({ ok: true, data: { id: "E-16", kind: "tx", at: "2026-12-09 00:00", text, ref: "signature", cited_in: [] }, meta: { read_at: "2026-12-09T00:00:00Z" } });
  await act(async () => pending.resolve[1](reply("Current transfer")));
  await waitFor(() => expect(screen.getAllByText(/Current transfer/).length).toBeGreaterThan(0));
  await act(async () => pending.resolve[0](reply("Stale transfer")));
  expect(screen.queryByText(/Stale transfer/)).toBeNull();
  expect(pending.calls[1]).toEqual(["fud", "E-16", { buildId: "second" }]);
});
