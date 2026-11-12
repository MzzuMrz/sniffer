import { readFileSync } from "node:fs";
import { z } from "zod";
import {
  addressSchema,
  aliasSchema,
  evidenceKeySchema,
  instantSchema,
  levelSchema,
  moduleSchema,
  rawSchema,
  signatureSchema,
} from "./primitives.js";

/**
 * The format of the test cases in docs/backend/cases.md: the facts of a case and, in the same
 * block, what the engine is expected to conclude (links, groups, findings, gaps, module statuses).
 */

const moveSchema = z.strictObject({
  from: addressSchema,
  to: addressSchema,
  asset: z.union([z.literal("SOL"), addressSchema]),
  raw: rawSchema,
});
const transactionSchema = z.strictObject({
  signature: signatureSchema,
  at: instantSchema,
  slot: z.number().int().positive(),
  kind: z.enum(["transfer", "swap", "create", "migrate"]),
  fee_payer: addressSchema,
  fee_lamports: z.number().int().nonnegative(),
  moves: z.array(moveSchema).min(1),
});
export const caseFileEvidenceSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    alias: aliasSchema,
    key: evidenceKeySchema,
    kind: z.literal("tx"),
    at: instantSchema,
    at_end: instantSchema.optional(),
    summary: z.string().min(1),
    signatures: z.array(signatureSchema).min(1),
    source: z.string().min(1),
    read_at: instantSchema,
  }),
  z.strictObject({
    alias: aliasSchema,
    key: evidenceKeySchema,
    kind: z.literal("account"),
    at: instantSchema,
    summary: z.string().min(1),
    account: addressSchema,
    slot: z.number().int().positive(),
    source: z.string().min(1),
    read_at: instantSchema,
  }),
  z.strictObject({
    alias: aliasSchema,
    key: evidenceKeySchema,
    kind: z.literal("social"),
    at: instantSchema,
    summary: z.string().min(1),
    post_url: z.url(),
    capture_url: z.url(),
    captured_at: instantSchema,
    source: z.string().min(1),
    read_at: instantSchema,
  }),
]);
const labelSchema = z.strictObject({
  label: z.string().min(1),
  category: z.string().min(1),
  label_source: z.string().min(1),
  read_at: instantSchema,
});
const walletSchema = z.strictObject({
  address: addressSchema,
  roles: z.array(z.enum(["deployer", "holder", "funder", "service", "pool", "program_owned"])).min(1),
  external: z.boolean(),
  external_reason: z.string().min(1).optional(),
  labels: z.array(labelSchema),
  note: z.string().optional(),
});
const linkSchema = z.strictObject({
  id: z.string().regex(/^L-\d{2}$/),
  from: addressSchema,
  to: addressSchema,
  type: z.enum(["funding", "token_transfer", "mixed", "shared_service", "timing"]),
  level: levelSchema,
  evidence: z.array(aliasSchema),
  gaps: z.array(z.string()).optional(),
  reason: z.string().min(1),
  caveat: z.string().min(1),
});
const findingSchema = z.strictObject({
  id: z.string().regex(/^F-\d{2}$/),
  module: moduleSchema,
  level: levelSchema,
  text: z.string().min(1),
  evidence: z.array(aliasSchema),
  gaps: z.array(z.string()).optional(),
  alternatives: z.array(z.string().min(1)).optional(),
  confirm_with: z.string().min(1).optional(),
});
const gapSchema = z.strictObject({
  id: z.string().regex(/^G-\d{2}$/),
  module: moduleSchema,
  kind: z.enum([
    "trace_end",
    "source_unavailable",
    "check_failed",
    "capture_missing",
    "unconfirmed_deletion",
    "conflicting_sources",
    "unverifiable",
    "link_unconfirmed",
  ]),
  tag: z.enum(["open", "partial", "trace", "link", "social", "off-chain"]),
  text: z.string().min(1),
  evidence: z.array(aliasSchema).optional(),
});
export const caseFileSchema = z.strictObject({
  case: z.enum(["B", "C"]),
  title: z.string().min(1),
  cutoff: instantSchema,
  token: z.strictObject({
    mint: addressSchema,
    name: z.string(),
    symbol: z.string(),
    decimals: z.number().int(),
    supply_raw: rawSchema,
    token_program: addressSchema,
    launchpad: z.literal("pump.fun"),
    created_at: instantSchema,
    creator: addressSchema,
    bonding_curve: addressSchema,
    migrated_at: instantSchema.nullable(),
    pool: addressSchema.nullable(),
    lp_burned: z.boolean().nullable(),
    mint_authority: addressSchema.nullable(),
    freeze_authority: addressSchema.nullable(),
    metadata_mutable: z.boolean().nullable(),
    read_at: instantSchema,
    source: z.string(),
  }),
  wallets: z.array(walletSchema),
  transactions: z.array(transactionSchema),
  evidence: z.array(caseFileEvidenceSchema),
  holdings: z.array(
    z.strictObject({ owner: addressSchema, raw: rawSchema, pct: z.number(), known: z.boolean(), read_at: instantSchema }),
  ),
  top10_pct_excluding_known: z.number(),
  other_launches: z.array(
    z.strictObject({
      mint: addressSchema,
      symbol: z.string(),
      created_at: instantSchema,
      evidence: aliasSchema,
      dev_bought_raw: rawSchema,
      dev_holds_raw: rawSchema,
      market_cap_usd: z.strictObject({ value: z.string(), source: z.string(), read_at: instantSchema }),
    }),
  ),
  market: z.array(z.strictObject({ field: z.string(), value: z.string(), source: z.string().min(1), read_at: instantSchema })),
  checks: z.array(
    z.strictObject({
      check: z.string(),
      state: z.enum(["clear", "detected", "context", "unverified"]),
      observed: z.record(z.string(), z.unknown()),
      evidence: z.array(aliasSchema).optional(),
      gap: z.string().optional(),
      source: z.string().min(1),
      read_at: instantSchema,
    }),
  ),
  social: z
    .strictObject({
      account_id: z.string(),
      linked_by: z.string(),
      linked_evidence: z.array(aliasSchema),
      posts: z.array(
        z.strictObject({
          post_id: z.string(),
          created_at: instantSchema,
          state: z.enum(["online", "deleted", "inaccessible"]),
          evidence: z.array(aliasSchema),
          last_check: z.strictObject({ at: instantSchema, via: z.string(), result: z.string() }),
          delete_event: z.null(),
        }),
      ),
    })
    .optional(),
  links: z.array(linkSchema),
  groups: z.array(z.strictObject({ id: z.string(), wallets: z.array(addressSchema), links: z.array(z.string()) })),
  findings: z.array(findingSchema),
  gaps: z.array(gapSchema),
  modules: z.record(moduleSchema, z.enum(["ready", "partial", "failed"])),
});
export type CaseFile = z.infer<typeof caseFileSchema>;
export type CaseFileEvidence = z.infer<typeof caseFileEvidenceSchema>;

const CASES_MD = new URL("../../../docs/backend/cases.md", import.meta.url);

/** Reads the JSON blocks of docs/backend/cases.md that carry a case. */
export function loadCaseFiles(markdown = readFileSync(CASES_MD, "utf8")): CaseFile[] {
  const blocks = [...markdown.matchAll(/```json\n([\s\S]*?)\n```/g)].map(m => m[1] ?? "");
  return blocks
    .map((block): unknown => JSON.parse(block))
    .filter(value => typeof value === "object" && value !== null && "case" in value)
    .map((value, i) => {
      const parsed = caseFileSchema.safeParse(value);
      if (!parsed.success) throw new Error(`cases.md data block ${i + 1}:\n${z.prettifyError(parsed.error)}`);
      return parsed.data;
    });
}

export function loadCaseFile(id: "B" | "C"): CaseFile {
  const found = loadCaseFiles().find(c => c.case === id);
  if (found === undefined) throw new Error(`case ${id} is missing from docs/backend/cases.md`);
  return found;
}
