import { z } from "zod";
import { displayTextSchema } from "./primitives.js";

/** What a watch looks at. */
export const watchKindSchema = z.enum(["token", "wallet", "account"]);
export type WatchKind = z.infer<typeof watchKindSchema>;

/**
 * A watch rule. `target` is display text ($TICKER, shortened address, @account). `rule` is display
 * text too: one rule, or several joined by " · ".
 */
export const watchSchema = z.strictObject({
  id: z.string().min(1),
  kind: watchKindSchema,
  target: displayTextSchema,
  rule: displayTextSchema,
});
export type Watch = z.infer<typeof watchSchema>;

/** `data` of GET /watches. */
export const watchesDataSchema = z.array(watchSchema);

/** What POST /watches receives. `rule` must be one of the texts offered for the kind. */
export const createWatchInputSchema = z.strictObject({
  kind: watchKindSchema,
  target: displayTextSchema,
  rule: displayTextSchema,
});
export type CreateWatchInput = z.infer<typeof createWatchInputSchema>;

/** `data` of DELETE /watches/{id}. */
export const deletedWatchDataSchema = z.strictObject({ id: z.string().min(1) });
export type DeletedWatchData = z.infer<typeof deletedWatchDataSchema>;
