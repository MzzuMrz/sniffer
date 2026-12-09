# Recorded runs for the Long Tail presentation

This tooling publishes evidence of existing behavior, without a hosted API, provider calls or new product modes.
The public guide is [`reproduce.html`](../../web/public/proof/reproduce.html). It identifies every artifact's
source and limitations. The current dataset is a historical trial, not a launchpad-wide study.

From the repository root, after installing both packages:

```sh
pnpm --dir api build
node scripts/proof/prepare.mjs
node scripts/proof/verify.mjs
```

After building the web, `node scripts/proof/smoke.mjs` exercises the published journey at desktop and phone
sizes: video playback, local proof links, both study URL forms, and the fictional PDF download, with no API.

`prepare.mjs` replays `api/src/live/fixtures/coingecko-launch-markets.json` through the existing readers, with
the same fixed clock as the existing tests. It has no real credentials, reads no `.env`, and refuses missing
recorded responses. The four markets are independent; no shared deployer is asserted.

For screenshots, PDFs and video, install Playwright's Chromium, FFmpeg and Python's PyMuPDF, then:

```sh
node scripts/proof/capture.mjs --stills-only
node scripts/proof/capture.mjs
```

The capture server uses port 5194 and the ordinary Vite configuration. Only the capture tool intercepts
study requests with the frozen public payloads. The production site stays on its existing API/mock adapter.
The local chart sheet imports `Spark` and the existing report's `drawLaunchSpark`; it is not built into the site.
The separate case-0142 PDF comes from the unchanged `buildCaseReport` flow and is labeled fictional.

Review the PNGs and every rendered PDF page in `build/proof/`. Then update and check the artifact manifest:

```sh
node scripts/proof/verify.mjs --write-manifest
node scripts/proof/verify.mjs
```

The committed study export already contains the evidence needed for reproduction. The optional
`export-study.mjs` requires `PROOF_STUDY_DATABASE_URL` pointing to the original `study_trial` database. It selects
only the snapshot stored at `2026-12-03T16:27:02.406Z`, exports the public derived token fields and census-hour
counts, and forces a read-only connection. It never starts the API, runs migrations, schedules jobs or calls
providers. It rejects token outcomes newer than the snapshot. Do not replace the preserved export with later
outcomes or describe its incomplete creator lookbacks as a first-time/serial comparison.

All artifacts are under `web/public/proof/`. The manifest records the baseline revision, source hashes, fixture
hash, artifact hashes and claim-to-data pointers. A new PDF has a generation timestamp and a new recording
has different timing; regenerate hashes only after reviewing changes. No source databases or raw candle
responses are copied into the public package.
