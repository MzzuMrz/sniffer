import { z } from "zod";
import { displayTextSchema } from "./primitives.js";

/** What a watch looks at. */
export const watchKindSchema = z.enum(["token", "wallet", "account"]);
export type WatchKind = z.infer<typeof watchKindSchema>;

/**
 * A watch rule. `target` is display text ($TICKER, shortened address, @account). `rule` is display
 * text too: one rule, or several joined by " · ".
 */
/** What the target is, complete (contract-changes.md C06, additive): null when it could not be resolved. */
export const watchTargetRefSchema = z.strictObject({ address: z.string().optional(), mint: z.string().optional(), handle: z.string().optional() }).nullable();

/** One rule of a watch by id, with its parameters and its label (C06, additive). */
export const watchRuleSchema = z.strictObject({
  rule_id: z.string().regex(/^(token|wallet|account)\.[a-z_]+$/),
  params: z.record(z.string(), z.union([z.string(), z.number()])),
  label: displayTextSchema,
});

export const watchSchema = z.strictObject({
  id: z.string().min(1),
  kind: watchKindSchema,
  target: displayTextSchema,
  rule: displayTextSchema,
  target_ref: watchTargetRefSchema.optional(),
  rules: z.array(watchRuleSchema).optional(),
});
export type Watch = z.infer<typeof watchSchema>;

/** `data` of GET /watches. */
export const watchesDataSchema = z.array(watchSchema);

/**
 * What POST /watches receives. `rule` must be one of the texts offered for the kind; a client that
 * knows the catalog may send `rule_id` and `params` instead (C06, additive).
 */
export const createWatchInputSchema = z.strictObject({
  kind: watchKindSchema,
  target: displayTextSchema,
  rule: displayTextSchema.optional(),
  rule_id: z.string().optional(),
  params: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});
export type CreateWatchInput = z.infer<typeof createWatchInputSchema>;

/** `data` of DELETE /watches/{id}. */
export const deletedWatchDataSchema = z.strictObject({ id: z.string().min(1) });
export type DeletedWatchData = z.infer<typeof deletedWatchDataSchema>;
