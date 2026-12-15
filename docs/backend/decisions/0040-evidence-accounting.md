# ADR 0040: Canonical movements and build-scoped evidence

Date: 2026-12-09
Status: accepted (complete FUD audit correction requested by the user)

A transaction can contain several trades and transfers. Its signature identifies evidence; each
movement retains instruction position and exact integer amount. A transaction-wide kind cannot
classify every movement, and a generic program account cannot stand in for a pool or an exchange.

All presenters consume canonical movements, shared holder/control readings and derived accounting.
Funding roles require directional transfers; a return requires both legs in its cited evidence.
Unknown authority, incomplete history and unreconciled balances produce explicit gaps.

Case aliases remain stable. Evidence descriptions and movements are versioned by build, so parser
corrections can update new reports without changing old snapshots. Reads can pin the build, and
exports must do so. A new transaction has one evidence alias; patterns cite individual aliases.
Legacy grouped evidence remains readable.

Trace depth and credit limits remain bounded. Recipient token sales are separate from creator
sales, with attribution bounds where inventory mixes. Transfer alone is not a sale or common control.
