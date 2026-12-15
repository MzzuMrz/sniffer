import { z } from "zod";
import { custodyFactSchema } from "../domain/facts.js";
const raw = z.string().regex(/^\d+$/);
const signed = z.string().regex(/^-?\d+$/);
export const creatorActivitySchema = z.strictObject({
  bought_raw: raw, direct_sold_raw: raw, transferred_raw: raw, direct_sales_complete: z.boolean(),
  recipients: z.array(z.strictObject({ address: z.string(), raw, signatures: z.array(z.string()), custody: custodyFactSchema.nullable() })),
  receiver_sales: z.array(z.strictObject({ signature: z.string(), address: z.string(), lower_raw: raw, upper_raw: raw })),
  receiver_sold_lower_raw: raw, receiver_sold_upper_raw: raw,
  unresolved_recipients: z.array(z.string()), attribution: z.literal("token_provenance_bounds_not_common_ownership"),
});
export const solLedgerSchema = z.strictObject({
  from: z.iso.datetime(), to: z.iso.datetime(), complete: z.boolean(), opening_raw: raw.nullable(), closing_raw: raw.nullable(),
  coverage: z.strictObject({
    history_complete: z.boolean(), accounted_transactions: z.number().int().nonnegative(),
    compared_boundaries: z.number().int().nonnegative(), unverified_boundaries: z.number().int().nonnegative(),
    missing_balance_transactions: z.number().int().nonnegative(),
  }).optional(),
  rows: z.array(z.strictObject({ signature: z.string(), at: z.iso.datetime(), protocol_actions: z.array(z.string()), pre: raw, post: raw, change: signed, unexplained: signed, discontinuity: signed,
    discontinuity_known: z.boolean().optional(),
    accounting_issues: z.array(z.enum(["accounting_unavailable", "same_slot_order_unverified", "intervening_history_unreconciled", "transaction_movement_unclassified"])).optional(),
    transfer_in: raw, transfer_out: raw, rent_paid: raw, close_received: raw, fees: raw, wrapped: raw,
    protocol_credit: raw.optional(), protocol_debit: raw.optional(), wsol_in: raw.optional(), wsol_out: raw.optional() })),
  unresolved: z.array(z.string()),
});
export const concentrationMetricsSchema = z.strictObject({
  top10_pct_total_supply: z.number(), denominator_raw: raw, denominator: z.literal("total_supply"),
  excluded: z.array(z.strictObject({ address: z.string(), raw, category: z.string() })),
  unclassified_programs_included: z.array(z.string()),
  read_at: z.iso.datetime(),
});
