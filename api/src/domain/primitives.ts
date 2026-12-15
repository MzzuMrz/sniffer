import { z } from "zod";
import { evidenceLevelSchema, moduleIdSchema } from "../contract/primitives.js";
import { base58ByteLength } from "./base58.js";

/**
 * Raw domain values (docs/backend/domain-model.md, "Convenciones"). Nothing here is a screen format:
 * addresses and signatures are complete, instants are ISO in UTC, amounts are integers as text.
 */

/** A full Solana address: base58 that decodes to 32 bytes. */
export const addressSchema = z
  .string()
  .refine(s => s.length >= 32 && s.length <= 44 && base58ByteLength(s) === 32, "expected a full address");
export type Address = z.infer<typeof addressSchema>;

/** A full transaction signature: base58 that decodes to 64 bytes. */
export const signatureSchema = z
  .string()
  .refine(s => s.length >= 86 && s.length <= 88 && base58ByteLength(s) === 64, "expected a full signature");
export type Signature = z.infer<typeof signatureSchema>;

/** ISO 8601 in UTC; the `Z` is mandatory. */
export const instantSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{3})?Z$/, "expected an ISO instant in UTC").refine(value => {
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) && new Date(parsed).toISOString().replace(".000Z", "Z") === value.replace(".000Z", "Z");
}, "expected a valid calendar instant");
export type Instant = z.infer<typeof instantSchema>;

/** A calendar day in UTC, for facts whose time of day is not known. */
export const daySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "expected YYYY-MM-DD").refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value, "expected a valid calendar day");

/** An integer amount without decimals, as text (never a JS number). */
export const rawSchema = z.string().regex(/^\d+$/, "expected an integer as text");

/** A decimal USD value as text. */
export const usdValueSchema = z.string().regex(/^\d+(\.\d+)?$/, "expected a decimal as text");

export const slotSchema = z.number().int().positive();

/** Evidence alias of a case: E-xx for transactions and account reads, S-xx for social captures. */
export const aliasSchema = z.string().regex(/^[ES]-\d{2,}$/, "expected E-xx or S-xx");

/** Content hash of a piece of evidence (ADR 0013). */
export const evidenceKeySchema = z.string().regex(/^sha256:[0-9a-f]{64}$/, "expected sha256:<hex>");

/** Stable id of a source, never a sentence ("solana-rpc", "helius-wallet-identity"). */
export const sourceIdSchema = z.string().min(1);

export const levelSchema = evidenceLevelSchema;
export const moduleSchema = moduleIdSchema;
