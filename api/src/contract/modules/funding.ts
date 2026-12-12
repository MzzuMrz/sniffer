import { solLedgerSchema } from "../accounting.js";
import { z } from "zod";
import { displayTextSchema, evidenceIdsSchema, hopWhenSchema } from "../primitives.js";
import { defineModule } from "./define.js";

/** What a hop is. `end` marks where the trace stops. */
export const hopTagSchema = z.enum(["transfer", "swap", "liquidity", "end"]);
export type HopTag = z.infer<typeof hopTagSchema>;

/**
 * One movement of value. `from`, `to` and `amount` are display text: a shortened address or a
 * service name, and an amount such as "120.00 SOL" or "2.0% -> 38.40 SOL".
 */
export const hopSchema = z.strictObject({
  when: hopWhenSchema,
  from: displayTextSchema,
  to: displayTextSchema,
  amount: displayTextSchema,
  tags: z.array(hopTagSchema).min(1),
  ev: evidenceIdsSchema.optional(),
  note: displayTextSchema.optional(),
  fromNote: displayTextSchema.optional(),
  toNote: displayTextSchema.optional(),
});
export type Hop = z.infer<typeof hopSchema>;

export const hopGroupSchema = z.strictObject({
  label: displayTextSchema,
  hops: z.array(hopSchema),
});
export type HopGroup = z.infer<typeof hopGroupSchema>;

/** 05 Funding trace: where the money came from and where it went. */
export const fundingModule = defineModule("funding", {
  groups: z.array(hopGroupSchema),
  sol_ledger: solLedgerSchema.optional(),
});
export type FundingPayload = z.infer<typeof fundingModule.payload>;
