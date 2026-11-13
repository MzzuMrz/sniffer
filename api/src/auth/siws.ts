import { createPublicKey, randomBytes, verify } from "node:crypto";
import { getBase58Encoder } from "@solana/kit";

/*
 * Sign-in with a Solana wallet (ADR 0022): the wallet signs a plain text message, never a
 * transaction. The message names the site, the wallet, a one-use nonce and when it expires; the
 * server issued it and keeps it, so it verifies the exact bytes it handed out.
 */

export type SignInMessage = {
  domain: string;
  uri: string;
  wallet: string;
  nonce: string;
  issuedAt: Date;
  expiresAt: Date;
};

const iso = (date: Date): string => date.toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * The text the wallet signs, in the shape of Sign-In With Solana (EIP-4361 adapted). Its first
 * bytes are ASCII text, so it can never be read as a transaction.
 */
export function signInMessage(m: SignInMessage): string {
  return [
    `${m.domain} wants you to sign in with your Solana account:`,
    m.wallet,
    "",
    "Sign in to Threadline. This is a message, not a transaction: signing it moves no funds and grants no permission.",
    "",
    `URI: ${m.uri}`,
    "Version: 1",
    "Chain ID: mainnet",
    `Nonce: ${m.nonce}`,
    `Issued At: ${iso(m.issuedAt)}`,
    `Expiration Time: ${iso(m.expiresAt)}`,
  ].join("\n");
}

/** A nonce: 16 random bytes, hex (SIWS asks for at least 8 alphanumeric characters). */
export const newNonce = (): string => randomBytes(16).toString("hex");

/** DER prefix of an Ed25519 public key in SubjectPublicKeyInfo form; the 32 raw bytes follow. */
const ED25519_SPKI_PREFIX = Buffer.from("302a300506032b6570032100", "hex");
const base58 = getBase58Encoder();

/** Bytes of a base58 string, or null when it is not base58 or not `length` bytes long. */
export function base58Bytes(value: string, length: number): Uint8Array | null {
  try {
    const bytes = base58.encode(value);
    return bytes.length === length ? new Uint8Array(bytes) : null;
  } catch {
    return null;
  }
}

/** Whether `signature` (base58, 64 bytes) is the wallet's Ed25519 signature of `message`'s UTF-8 bytes. */
export function verifySignature(wallet: string, message: string, signature: string): boolean {
  const key = base58Bytes(wallet, 32);
  const sig = base58Bytes(signature, 64);
  if (key === null || sig === null) return false;
  try {
    const publicKey = createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, key]), format: "der", type: "spki" });
    return verify(null, Buffer.from(message, "utf8"), publicKey, sig);
  } catch {
    return false;
  }
}
