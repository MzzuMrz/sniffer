import type { FullTransaction } from "../providers/helius.js";
import { PUMP_PROGRAM } from "./pump.js";
import { allInstructions } from "./transactions.js";

/*
 * Launchpads, by the program a token's creation transaction invokes (ADR 0036). A name here is a
 * fact of the chain: that program ran in the transaction that created the mint. Program ids were
 * checked against each launchpad's published address on 2026-11-25:
 * - Raydium LaunchLab (also behind bonk.fun): docs.raydium.io, reference/program-addresses.
 * - Meteora Dynamic Bonding Curve (behind Bags, Believe, Jupiter Studio): github.com/MeteoraAg/dynamic-bonding-curve.
 * - Moonshot: the program constant of the carbon-moonshot-decoder crate.
 * - MetaDAO Launchpad v0.7: its verified build on orbmarkets.io.
 */
export const LAUNCHPAD_PROGRAMS: Readonly<Record<string, string>> = {
  [PUMP_PROGRAM]: "pump.fun",
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: "Raydium LaunchLab",
  dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN: "Meteora DBC",
  MoonCVVNZFSYkqNXP6bxHLPL6QQJiMagDL3qcqUQTrG: "Moonshot",
  moontUzsdepotRGe5xsfip7vLPTJnVuafqdUWexVnPM: "MetaDAO",
};

/** The launchpad whose program ran in this transaction, or null when none of the known ones did. */
export function launchpadOf(tx: FullTransaction): string | null {
  for (const instruction of allInstructions(tx)) {
    const name = LAUNCHPAD_PROGRAMS[instruction.programId];
    if (name !== undefined) return name;
  }
  return null;
}
