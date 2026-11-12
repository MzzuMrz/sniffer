import { createHash } from "node:crypto";

/**
 * Identity of a piece of evidence (ADR 0013): a hash of what it is, not of when it was read. The
 * same transaction cited by two cases is one piece of evidence.
 */
const sha256 = (text: string): string => `sha256:${createHash("sha256").update(text).digest("hex")}`;

export const txKey = (signatures: readonly string[]): string => sha256(`tx:${[...signatures].sort().join(",")}`);
export const accountKey = (account: string, slot: number): string => sha256(`account:${account}:${slot}`);
export const socialKey = (captureUrl: string): string => sha256(`social:${captureUrl}`);
