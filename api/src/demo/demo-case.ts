import { grainFacts } from "../domain/fixtures/grain.js";
import { GRAIN_SAVED_CASES, GRAIN_VIEW } from "../domain/fixtures/grain-view.js";
import { analyzeCase } from "../engine/analyze.js";
import { presentCase, type PresentedCase } from "../presenters/index.js";

/**
 * Case 0142 as the demo serves it: GRAIN's raw facts through the engine and the presenters, once at
 * start. data.js's FIXTURE and EVIDENCE are not read; the closed list of differences between the two
 * is presenters/grain-differences.ts. The mint must be the one the frontend's mock uses.
 */
export function presentDemoCase(mint: string): PresentedCase {
  const facts = grainFacts();
  if (facts.token.mint !== mint) {
    throw new Error(`demo case: GRAIN's facts are for ${facts.token.mint}, but data.js names ${mint}`);
  }
  const analysis = analyzeCase(facts);
  return presentCase({ facts, analysis, view: GRAIN_VIEW, saved: GRAIN_SAVED_CASES });
}
