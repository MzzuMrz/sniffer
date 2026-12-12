# Hackathon release

Review branch: `feat/hackathon-ready`. Production stays on `main` until approval.
The user's manual steps and copy-ready form text are in
[`guia-entrega.pdf`](../hackathon/guia-entrega.pdf).

## Integrated work

| Source | Result |
| --- | --- |
| Existing workspace | Forensic accounting, build-pinned evidence and improved reports (ADR 0040); preserved in `bb4f667` |
| `origin/main` | Includes launch survival, market track record, universal tokens and test / closed-build fixes |
| `feat/hackathon-proof` at `e60635f` | Historical snapshots, four-market offline replay, captions, video, screenshots, proof page and reproduction scripts |
| `MzzuMrz/feat-long-tail-analytics`, `docs/readme-for-judges` | Same commit as `origin/main`; no unique commits to merge |

The proof branch's older exporter was not restored over the new forensic report. `drawLaunchSpark` is
shared by the current report layout and proof sheet; reports and video were regenerated from these sources.

## Verify locally

Node 22+, pnpm 10.17.1, Docker, FFmpeg / ffprobe and Playwright Chromium are required.
Run from the repository root:

```sh
pnpm install:all
pnpm --dir api services:up
pnpm --dir api exec playwright install chromium
pnpm verify:hackathon
```

`verify:hackathon` runs API typecheck, lint, 743 backend tests, build and OpenAPI checks; web tests and
build; API browser tests; the eight-response offline replay; artifact hashes; and desktop / phone smoke
checks. Test counts may grow. No provider key is needed. Reproduction never falls through to the network.

To preview only the public site, without Docker or keys:

```sh
pnpm --dir web install --frozen-lockfile
pnpm --dir web build
pnpm --dir web preview --host 127.0.0.1
```

The `hackathon-proof` GitHub Actions workflow reproduces the recordings and tests the static browser
journey. Existing `api`, `web` and `no-env` workflows remain in place. Check their actual run status before
merging; a missing check is not a successful run.

## Cloudflare account check

The first branch build returned a failed `Workers Builds: sniffer` check. GitHub exposes only its
[dashboard link](https://dash.cloudflare.com/676fe1f334786faefa5c85f0af47f728/workers/services/view/sniffer/production/builds/2878d9ca-48b1-4547-b3c8-206d47e87d3d),
not the error or logs. No Cloudflare account session is available to this checkout. The local Wrangler
4.173.1 dry run succeeds with 23 static assets; this does not prove the account build works. Inspect the
authenticated log and retry the branch build before merging. The PDF includes this manual step.

## Publish after approval

1. Review and merge the PR into `main`.
2. In the existing Cloudflare Worker `sniffer`, keep Workers Builds root `web`, build `pnpm run build`,
   deploy `npx wrangler deploy`. Leave `VITE_API_URL` unset. The checked-in Wrangler config serves static
   assets with SPA fallback. `VITE_SITE_URL=https://sniffer.mmrzz.com` enables absolute preview images.
3. Wait for that commit's production build to succeed. Check `/#proof`, video playback, PDFs, JSON,
   `/launchpads` and `/launchpads/`, and export case 0142 from a private browser window.
4. Upload `web/public/proof/walkthrough.mp4` to YouTube, Loom or X with link access. Check it signed out.
5. Submit on the official Analytics, Data & Media track with the repository link, external video link,
   prepared text and actual team handles. Save the receipt / confirmation.

The official form was read on 2026-12-12. It closes on 2026-12-15 at 23:59:59 UTC (20:59:59 in Argentina).
Direct MP4 hosting is useful for the site but does not meet the form's named video-platform requirement.

## Scope of the evidence

The study snapshot is from 2026-12-03: four counted hours, 6,285 launches, 158 followed, 150 with trading,
one still trading at day 7. Other launchpad follow-ups and complete creator lookbacks are absent. The
market replay covers four independent markets, not a shared-deployer case. The interactive case is
fictional. This release does not deploy the API, run a paid backfill or claim fresh data.

Source: [official event and form](https://superteam.fun/earn/hackathon/long-tail/).
