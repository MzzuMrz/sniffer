import type { LabelFact } from "../domain/facts.js";

/**
 * Bridge programs on Solana, each as its project's own documentation lists it (checked 2026-11-12).
 * A transaction that invokes one of them moves funds to or from another chain: the funding trace
 * ends there with "visibility ends" (rule 4, ADR 0018). Helius Parsed Events does not name these
 * programs (`programName: null` for Wormhole and deBridge, seen live), so the label's source is
 * this registry, and each entry carries the page it comes from.
 *
 * Not listed: Allbridge Core (no Solana program address found in its documentation) and Circle CCTP
 * V1 (Circle's page lists only V2).
 */
export const BRIDGE_PROGRAMS: Readonly<Record<string, { name: string; docs: string }>> = {
  worm2ZoG2kUd4vFXhvjh93UUH596ayRfgQ2MgjNMTth: { name: "Wormhole Core", docs: "https://wormhole.com/docs/reference/contract-addresses/" },
  wormDTUJ6AWPNvk59vGQbDvGJmqbDTdgWgAqcLBCgUb: { name: "Wormhole Wrapped Token Transfers", docs: "https://wormhole.com/docs/reference/contract-addresses/" },
  src5qyZHqTqecJV4aY6Cb6zDZLMDzrDKKezs22MPHr4: { name: "deBridge DlnSource", docs: "https://docs.debridge.com/dln-details/overview/deployed-contracts.md" },
  dst5MGcFPoBeREFAA5E3tU5ij8m5uVYwkzkSAbsLbNo: { name: "deBridge DlnDestination", docs: "https://docs.debridge.com/dln-details/overview/deployed-contracts.md" },
  mayan34VedncxdK2XobtvWFDXQASUTBXhUVzt2kKgny: { name: "Mayan Swift", docs: "https://docs.mayan.finance/architecture/swift.md" },
  BLZRi6frs4X4DNLw56V4EXai1b6QVESN1BhHBTYM9VcY: { name: "Mayan Swift (earlier version)", docs: "https://docs.mayan.finance/architecture/swift.md" },
  CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe: { name: "Circle CCTP TokenMessengerMinterV2", docs: "https://developers.circle.com/cctp/solana-programs" },
  CCTPV2Sm4AdWt5296sk4P66VBZ7bEhcARwFaaS9YPbeC: { name: "Circle CCTP MessageTransmitterV2", docs: "https://developers.circle.com/cctp/solana-programs" },
};

export const BRIDGE_SOURCE = "bridge-registry";

/** The label of a bridge program, citing the registry (and, in the registry, the project's page). */
export function bridgeLabel(program: string, readAt: string): LabelFact | null {
  const entry = BRIDGE_PROGRAMS[program];
  return entry === undefined ? null : { label: `${entry.name} bridge program`, category: "bridge", label_source: BRIDGE_SOURCE, read_at: readAt };
}
