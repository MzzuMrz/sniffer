/** Base58 as Solana uses it (the Bitcoin alphabet: no 0, O, I or l). */
export const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Byte length of a base58 string, or null when it is not base58. */
export function base58ByteLength(text: string): number | null {
  let value = 0n;
  for (const char of text) {
    const digit = BASE58_ALPHABET.indexOf(char);
    if (digit < 0) return null;
    value = value * 58n + BigInt(digit);
  }
  let length = 0;
  for (; value > 0n; value >>= 8n) length++;
  for (const char of text) {
    if (char !== "1") break;
    length++;
  }
  return length;
}
