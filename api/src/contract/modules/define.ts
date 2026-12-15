import { z } from "zod";
import { BASE58_ADDRESS, servedModuleStatusSchema, type ModuleId } from "../primitives.js";
import { gapSchema } from "../shared.js";

/**
 * C01, additive: the payload's address book, every short form it shows (`5Lf1…a9F3`) with the whole
 * address, so the reader can copy it. Optional: payloads stored before it have none.
 */
export const addressBookSchema = z.record(z.string().regex(/^\S+…\S+$/, "expected a short address like 5Lf1…a9F3"), z.string().regex(BASE58_ADDRESS));

/**
 * A module payload exists in two forms:
 *  - `fixture`: how data.js stores it, the payload plus its `sources`;
 *  - `data`: what GET /cases/{id}/modules/{module} answers, `{ module, status, ...payload }`,
 *    with `sources` moved to `meta.sources`.
 */
export const defineModule = <const Id extends ModuleId, Shape extends z.ZodRawShape>(id: Id, shape: Shape) => {
  const payload = z.strictObject({ gaps: z.array(gapSchema).optional(), ...shape, addresses: addressBookSchema.optional() });
  return {
    id,
    payload,
    fixture: payload.extend({ sources: z.array(z.string().min(1)) }),
    data: payload.extend({ module: z.literal(id), status: servedModuleStatusSchema }),
  };
};
