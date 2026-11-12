import { plain, violations } from "./policy.js";

/**
 * Every text the engine and the presenters emit goes through a template registered here. A
 * template has an id, the function that renders it and example parameters; the language test
 * renders every template with its examples and checks the policy. Rendering checks the policy
 * too, so a text that breaks it never leaves.
 */

export class PolicyError extends Error {}

type Registered = { id: string; examples: () => string[]; allowOwnership: boolean };
const REGISTRY = new Map<string, Registered>();

/** A text as a template rendered it, quote marks included. */
export type Render = { id: string; allowOwnership: boolean; marked: string };
let recording: Render[] | null = null;

/**
 * Defines a template. `render` may wrap quotes of evidence with `quote()`; `examples` returns
 * sample parameters. Set `allowOwnership` only for hypotheses (rule 2 allows them to name one).
 */
export function template<P>(
  id: string,
  render: (params: P) => string,
  examples: readonly NoInfer<P>[],
  options: { allowOwnership?: boolean } = {},
): (params: P) => string {
  if (REGISTRY.has(id)) throw new Error(`template ${id} is defined twice`);
  const allowOwnership = options.allowOwnership === true;
  const finish = (marked: string): string => {
    recording?.push({ id, allowOwnership, marked });
    const broken = violations(marked, { allowOwnership });
    if (broken.length > 0) {
      throw new PolicyError(`template ${id} produced a forbidden text (${broken.map(b => `${b.rule}: "${b.match}"`).join(", ")}): ${plain(marked)}`);
    }
    return plain(marked);
  };
  REGISTRY.set(id, { id, allowOwnership, examples: () => examples.map(params => render(params)) });
  return params => finish(render(params));
}

/** A fixed text. */
export const fixed = (id: string, text: string): string => template<Record<string, never>>(id, () => text, [{}])({});

/** Every registered template, with its examples rendered and marked (for the language test). */
export function registeredTemplates(): { id: string; allowOwnership: boolean; marked: string[] }[] {
  return [...REGISTRY.values()].map(t => ({ id: t.id, allowOwnership: t.allowOwnership, marked: t.examples() }));
}

/** Runs `fn` and returns every text rendered meanwhile, with its quote marks (for the language test). */
export function recordRenders<T>(fn: () => T): { result: T; renders: Render[] } {
  const previous = recording;
  const renders: Render[] = [];
  recording = renders;
  try {
    return { result: fn(), renders };
  } finally {
    recording = previous;
  }
}
