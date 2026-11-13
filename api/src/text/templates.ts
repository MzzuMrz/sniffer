import { plain, verbatim, violations } from "./policy.js";

/**
 * Every text the engine and the presenters emit goes through a template registered here. A
 * template has an id, the function that renders it and example parameters; the language test
 * renders every template with its examples and checks the policy. Rendering checks the policy
 * too, so a text that breaks it never leaves.
 */

export class PolicyError extends Error {}

type Registered = { id: string; examples: () => string[] };
const REGISTRY = new Map<string, Registered>();

/** A text as a template rendered it, quote marks included. */
export type Render = { id: string; marked: string };
let recording: Render[] | null = null;

/**
 * Parameters whose value is always someone else's text: a token's symbol or name, symbols of
 * earlier launches, an X handle, username or bio, a third party's label. They enter every template
 * marked as verbatim, so the policy reads around them: a token named SCAM, or an earlier launch
 * named SAFE, is analyzed like any other (audit P4). Our own words around them are still checked.
 */
const EXTERNAL_PARAMS = new Set(["symbol", "symbols", "launches", "name", "handle", "username", "usernames", "bio", "label"]);

function markExternal<P>(params: P): P {
  if (typeof params !== "object" || params === null) return params;
  const marked: Record<string, unknown> = { ...(params as Record<string, unknown>) };
  for (const key of Object.keys(marked)) {
    const value = marked[key];
    if (typeof value !== "string") continue;
    if (EXTERNAL_PARAMS.has(key)) marked[key] = verbatim(value);
    /* A text another template rendered keeps its marks (a finding's text inside the summary). */
    else marked[key] = markedOf(value);
  }
  return marked as P;
}

/**
 * Defines a template. `render` may wrap quotes of evidence with `quote()`; `examples` returns
 * sample parameters. Every template is held to the whole policy: no exemption by evidence level,
 * and no exemption for our own words around a third party's text.
 */
export function template<P>(
  id: string,
  render: (params: P) => string,
  examples: readonly NoInfer<P>[],
): (params: P) => string {
  if (REGISTRY.has(id)) throw new Error(`template ${id} is defined twice`);
  const finish = (marked: string): string => {
    recording?.push({ id, marked });
    const broken = violations(marked);
    if (broken.length > 0) {
      /* The message names the rule only: the text may hold a third party's words or the forbidden phrase itself. */
      throw new PolicyError(`template ${id} produced a forbidden text (${broken.map(b => b.rule).join(", ")})`);
    }
    const shown = plain(marked);
    remember(shown, marked);
    return shown;
  };
  REGISTRY.set(id, { id, examples: () => examples.map(params => render(markExternal(params))) });
  return params => finish(render(markExternal(params)));
}

/*
 * The marked form of every text a template rendered, so a later check (the invariants) reads it the
 * way the template did: around a third party's words. Bounded: the oldest entries go first.
 */
const MARKED = new Map<string, string>();
const MARKED_LIMIT = 20_000;
function remember(shown: string, marked: string): void {
  if (shown === marked) return;
  MARKED.set(shown, marked);
  if (MARKED.size > MARKED_LIMIT) {
    const oldest = MARKED.keys().next().value;
    if (oldest !== undefined) MARKED.delete(oldest);
  }
}

/** The text as its template marked it (third-party words marked), or the text itself. */
export const markedOf = (shown: string): string => MARKED.get(shown) ?? shown;

/** A fixed text. */
export const fixed = (id: string, text: string): string => template<Record<string, never>>(id, () => text, [{}])({});

/** Every registered template, with its examples rendered and marked (for the language test). */
export function registeredTemplates(): { id: string; marked: string[] }[] {
  return [...REGISTRY.values()].map(t => ({ id: t.id, marked: t.examples() }));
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
