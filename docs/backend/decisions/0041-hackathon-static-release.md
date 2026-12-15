# 0041 · Hackathon release on Cloudflare with dated evidence

Date: 2026-12-12 · Status: archived for the final delivery. Production assumptions superseded by [ADR 0043](0043-long-tail-live-submission.md).

## Context

The December 4 hosting decision recorded in `progress.md` requires zero recurring cost and keeps the
API offline until a permanent origin is available. The user requested a separate review branch and
integration of useful work from other branches. `feat/hackathon-proof` contains historical study results,
an offline market replay and presentation media. The current workspace contains the newer forensic
accounting and build-pinned report implementation (ADR 0040).

## Decision

- Merge both implementations on the review branch, including current `origin/main`. Retain all report
  evidence, accounting and immutable-build behavior. Share one PDF chart renderer with the replay sheet.
- Serve the existing fictional interactive case and explicitly dated evidence package as static assets
  on the existing Cloudflare Worker `sniffer`. `web/wrangler.jsonc` declares the SPA fallback and `dist/`.
  There is no Worker script, database, provider key, background job or paid infrastructure in this release.
- Keep the historical results separate from live readings. `/launchpads` on the static build explains
  where to inspect the recorded study. It does not invent current results or a complete backfill.
- Validate source and artifact hashes, offline reproduction, browser navigation, video playback and PDF
  download. CI runs this public journey without provider credentials or a database.
- Production publication, external video upload and submission remain manual, after the user's approval.
  `docs/hackathon/guia-entrega.pdf` gives those steps and the form answers.

## Consequences

This supersedes the Vercel / Google VM choice in ADR 0039 for the hackathon release. The old deployment
files remain available for a future hosting decision; their cost assumptions are not current guidance.
New-token investigation and a continuously updated census still require the live API. Four observed
hours cannot establish launchpad-wide survival or creator-history comparisons.

The official submission form requires a public repository, a video no longer than three minutes hosted
on YouTube, Loom or X, a pitch, CoinGecko's role, Solana usage and team X handles. The MP4 is prepared;
uploading it and supplying handles are user actions. The separate PDF records the deadline and links.

References checked on 2026-12-12:
- [Official event and form](https://superteam.fun/earn/hackathon/long-tail/)
- [Builder kit and attribution](https://faint-thicket-5vqq.here.now/index.html)
- [Cloudflare static SPA configuration](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)
