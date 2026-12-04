/*
 * Which launches the survival study follows (ADR 0038): a uniform sample by a hash of the mint, so it
 * does not depend on how a token did and anyone can recompute it.
 */

/** FNV-1a, 32 bits, over the mint's characters. */
export function fnv1a(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Whether a launch is followed: its hash mod 1,000 under the launchpad's rate per thousand (all when unnamed). */
export function sampled(mint: string, launchpad: string, permille: Readonly<Record<string, number>>): boolean {
  const rate = permille[launchpad] ?? 1000;
  return fnv1a(mint) % 1000 < rate;
}
