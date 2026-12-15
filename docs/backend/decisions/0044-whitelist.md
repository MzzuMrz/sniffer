# 0044 · Whitelist

Date 2026-12-15 · Accepted

## Context

The project opens a whitelist on X ("whitelist open → sniffer.mmrzz.com"). The technical authority asked
for a link on the home page to a form with only an email and a wallet, stored in a Postgres table.

## Decision

- `POST /whitelist` (C40) takes `{ email, wallet }`. The email is trimmed and lowercased and must be a
  valid address of at most 254 characters; the wallet is a base58 Solana address. One row per wallet in
  the `whitelist` table (`wallet` unique, `email`, `created_at`); a wallet sent again keeps its first row.
- The answer is `{ joined: true }` (201) whether the row is new or not, so the route never tells who is
  on the list. Nothing reads the list back over the API: it is read in Postgres.
- It is a normal write: session cookie and CSRF token, the origin guard, the per-IP limit, and its own
  per-IP limit equal to sign-in's (`RATE_LIMIT_AUTH_PER_MIN`). No wallet signature: the form says so.
- The email is personal data: it is never logged, never put in a metric or an analytics event.
- Web: "join the whitelist" sits first in the gate's row of other ways in, outside the one filled button.
  It opens a dialog with the two fields (the wallet dialog's frame). `/#whitelist` opens it directly, for
  the link in the posts. The mock and the static build have no route, so they show no link.

## Consequences

- No double opt-in and no proof that the email or the wallet belongs to whoever sent them; anyone can put
  any wallet on the list once. If the list grants something, check the wallet then (a signature) or add
  email confirmation.
- No deletion route: a removal request is handled in Postgres by hand.
