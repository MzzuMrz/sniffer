import { z } from "zod";
import { mintSchema } from "./primitives.js";

/*
 * The whitelist (contract-changes.md C40, ADR 0044): a visitor leaves an email and a Solana wallet. Only
 * the real API has it; the mock does not. The list is never read back over the API.
 */

/** Longest email address accepted (RFC 5321's path limit). */
export const WHITELIST_EMAIL_MAX = 254;

/** Body of POST /whitelist. The email is trimmed and lowercased before it is stored. */
export const whitelistInputSchema = z.strictObject({
  email: z.email().max(WHITELIST_EMAIL_MAX),
  wallet: mintSchema,
});
export type WhitelistInput = z.infer<typeof whitelistInputSchema>;

/**
 * `data` of POST /whitelist: the wallet is on the list. The same answer whether it was added now or
 * already there, so the route never tells which wallets or emails are on it.
 */
export const whitelistJoinedSchema = z.strictObject({ joined: z.literal(true) });
export type WhitelistJoined = z.infer<typeof whitelistJoinedSchema>;
