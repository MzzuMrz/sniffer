import { z } from "zod";

/**
 * Parses `value` with `schema` and returns the typed result. On failure it throws with every issue
 * and its path, so a contract test says exactly which field of the fixture the schema rejects.
 */
export function parseOrFail<S extends z.ZodType>(schema: S, value: unknown, label: string): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new Error(`${label} does not match its schema:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
