import { z } from "zod";
import { addressSchema } from "./primitives.js";

/**
 * The saved view of a case (ADR 0016): presentation state, not a conclusion. The engine decides
 * which wallets and links exist; the view names them (node keys, link ids), places them on the
 * holder map and says which wallet the investigation is about. A case without a view gets keys
 * from short addresses, ids L-xx and a deterministic layout. contract-changes.md C08 asks who
 * computes the layout for real cases.
 */
export const caseViewSchema = z.strictObject({
  /** Wallets the investigation is about ("subject"). */
  focus: z.array(addressSchema),
  nodes: z.array(z.strictObject({ address: addressSchema, key: z.string().min(1), x: z.number(), y: z.number() })),
  links: z.array(z.strictObject({ from: addressSchema, to: addressSchema, id: z.string().min(1) })),
});
export type CaseView = z.infer<typeof caseViewSchema>;
