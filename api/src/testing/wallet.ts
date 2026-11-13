import { generateKeyPairSync, sign, type KeyObject } from "node:crypto";
import { getBase58Decoder } from "@solana/kit";
import type { HttpSession } from "./api-harness.js";

/** A throwaway Ed25519 wallet, as a browser wallet would hold it: its address and a signMessage. */
export type TestWallet = { address: string; signMessage(message: string): string; privateKey: KeyObject };

const base58 = getBase58Decoder();

export function testWallet(): TestWallet {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  /* The raw 32 bytes are the last 32 of the SPKI DER encoding. */
  const raw = publicKey.export({ format: "der", type: "spki" }).subarray(-32);
  return {
    address: base58.decode(raw),
    signMessage: message => base58.decode(sign(null, Buffer.from(message, "utf8"), privateKey)),
    privateKey,
  };
}

/** Signs `session` in with `wallet`, as the web would: ask for the message, sign it, send it back. */
export async function signIn(session: HttpSession, wallet: TestWallet): Promise<{ status: number; body: unknown }> {
  const challenge = await session.call("POST", "/auth/nonce", { wallet: wallet.address });
  const data = (challenge.body as { data: { message: string } | null }).data;
  if (data === null) throw new Error(`no sign-in message: ${JSON.stringify(challenge.body)}`);
  return session.call("POST", "/auth/verify", { wallet: wallet.address, message: data.message, signature: wallet.signMessage(data.message) });
}
