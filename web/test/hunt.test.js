import { describe, expect, it } from "vitest";
import { trailTarget } from "../src/components/HuntTrack.jsx";

/* The loader's trail (HuntTrack.jsx): it keeps moving while a case is read, follows the sections that
   ended, and reaches the end only when the summary is ready. */
describe("the hunt's trail", () => {
  it("is empty in line and after an analysis that ended without a summary", () => {
    expect(trailTarget("queued", 0, 60_000)).toBe(0);
    expect(trailTarget("ended", 1, 60_000)).toBe(0);
  });

  it("starts moving at once and keeps moving with time, slower and slower", () => {
    const at = ms => trailTarget("reading", 0, ms);
    expect(at(0)).toBeGreaterThan(0);
    const steps = [0, 5_000, 15_000, 30_000, 60_000, 120_000].map(at);
    for (let i = 1; i < steps.length; i++) expect(steps[i]).toBeGreaterThan(steps[i - 1]);
    expect(steps[2] - steps[1]).toBeGreaterThan(steps[5] - steps[4]);
  });

  it("never reaches the end before the summary is ready, however long it takes or however much ended", () => {
    for (const phase of ["reading", "results"]) {
      expect(trailTarget(phase, 0, 3_600_000)).toBeLessThan(0.95);
      expect(trailTarget(phase, 1, 3_600_000)).toBeLessThan(0.95);
    }
    expect(trailTarget("ready", 0, 0)).toBe(1);
  });

  it("follows the sections that ended when they are ahead of the clock", () => {
    expect(trailTarget("reading", 8 / 9, 1_000)).toBeGreaterThan(trailTarget("reading", 1 / 9, 1_000) + 0.5);
    expect(trailTarget("results", 0.5, 0)).toBeGreaterThan(trailTarget("results", 0, 0));
  });
});
