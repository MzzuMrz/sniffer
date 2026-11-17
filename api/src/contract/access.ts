import { z } from "zod";
import { isoInstantSchema, mintSchema } from "./primitives.js";

/*
 * Production additions to the contract (contract-changes.md C20 to C22, docs/backend/api-changelog.md):
 * sign-in with a wallet, the free-week queue and the place of a case in it. None of this exists in
 * the mock; every field the mock's routes answer with stays as it was, and the new ones are optional.
 */

/** Where a case's build stands in the analysis queue (C21): waiting with its place in line, or building. */
export const queueStateSchema = z.strictObject({
  state: z.enum(["waiting", "building"]),
  /** 1 is next. Null while building. */
  position: z.number().int().min(1).nullable(),
  /** Whether it spends a place of the free week. */
  free: z.boolean(),
});
export type QueueStateData = z.infer<typeof queueStateSchema>;

/** `data` of GET /queue: the free week as numbers. */
export const queueSummarySchema = z.strictObject({
  free_total: z.number().int().nonnegative(),
  free_used: z.number().int().nonnegative(),
  free_left: z.number().int().nonnegative(),
  closes_at: isoInstantSchema.nullable(),
  open: z.boolean(),
  waiting: z.number().int().nonnegative(),
  building: z.number().int().nonnegative(),
  concurrency: z.number().int().positive(),
});
export type QueueSummary = z.infer<typeof queueSummarySchema>;

/** Body of POST /auth/nonce. */
export const authNonceInputSchema = z.strictObject({ wallet: mintSchema });

/** `data` of POST /auth/nonce: the exact text to sign with the wallet (a message, never a transaction). */
export const authNonceDataSchema = z.strictObject({
  nonce: z.string().min(16),
  message: z.string().min(1),
  expires_at: isoInstantSchema,
});

/** Body of POST /auth/verify: the wallet, the message as received and its signature (base58, 64 bytes). */
export const authVerifyInputSchema = z.strictObject({
  wallet: mintSchema,
  message: z.string().min(1),
  signature: z.string().min(1),
});

/** Who is signed in. `free_analysis_used`: whether the wallet already spent its free analysis. */
export const meDataSchema = z.strictObject({
  wallet: mintSchema.nullable(),
  free_analysis_used: z.boolean(),
  /** Present, and true, only for a wallet of ADMIN_WALLETS: it analyzes without quota or limits (ADR 0028). */
  admin: z.literal(true).optional(),
  /**
   * Live mode, signed in (C28): whether the wallet may take a free analysis (it has an earlier
   * transaction, ADR 0022). `null`: its history could not be read now. Absent when nobody is signed
   * in, and in demo mode. An admin wallet: true.
   */
  eligible: z.boolean().nullable().optional(),
});
export type MeData = z.infer<typeof meDataSchema>;

/** `data` of POST /auth/logout. */
export const logoutDataSchema = z.strictObject({ signed_out: z.literal(true) });
