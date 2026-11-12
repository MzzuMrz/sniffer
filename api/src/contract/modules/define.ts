import { z } from "zod";
import { servedModuleStatusSchema, type ModuleId } from "../primitives.js";

/**
 * A module payload exists in two forms:
 *  - `fixture`: how data.js stores it, the payload plus its `sources`;
 *  - `data`: what GET /cases/{id}/modules/{module} answers, `{ module, status, ...payload }`,
 *    with `sources` moved to `meta.sources`.
 */
export const defineModule = <const Id extends ModuleId, Shape extends z.ZodRawShape>(id: Id, shape: Shape) => {
  const payload = z.strictObject(shape);
  return {
    id,
    payload,
    fixture: payload.extend({ sources: z.array(z.string().min(1)) }),
    data: payload.extend({ module: z.literal(id), status: servedModuleStatusSchema }),
  };
};
