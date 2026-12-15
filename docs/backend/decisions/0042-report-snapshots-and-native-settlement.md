# 0042 · Report snapshots, evidence groups and native settlements

Date 2026-12-13 · Accepted for local implementation

## Context

Long case exports repeat source aliases in prose. Older PDF fonts replace non-WinAnsi metadata
with question marks. Native account balances can also diverge from parsed movements when a program
updates lamports without a System Program transfer or the address history is incomplete.

## Decision

Executive and Forensic render one immutable case build. Executive cites the strongest findings and
links to their sources. Forensic embeds the full research payload with exact values and original
metadata. An evidence group ID derives from its sorted case aliases. The web expands its records on
demand. The full PDF lists stable group destinations and validates its evidence and links.

The native ledger independently decodes SOL settlements for Pump `sell_v3` from scoped trade events
with a matching token leg. It retains fees, account funding, closure and WSOL effects and never derives
a transfer from a suggested residual. It reports history coverage separately from observed balance
changes. The case's market path uses the existing CoinGecko read and stores its derived chart with
that build.

## Consequences

Reports for older builds keep the data, provenance and gaps originally published. Reprocessing raw
transactions can improve a subsequent local build. Unverified historical boundaries, program paths
and fees remain visible, with signed and gross amounts shown independently. No provider or
infrastructure changes are required.
