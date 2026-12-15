# Long Tail release decision

**NO-GO for submitting now. The local judge package and the signed-out public case are ready for review.** Remaining gates require the submitter's account access and permission to publish. Deadline **15 Dec 2026, 23:59 UTC** (20:59 Argentina). [Official track](https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/)

| External gate | What clears it |
| --- | --- |
| Public judge package | Publish the reviewed branch and open its README as a guest. The repo is public. GitHub's default branch still has the older README. |
| External video | Upload `output/long-tail/sniffer-live-demo.mp4` to an allowed platform and confirm guest playback. The local video is 2:06. |
| Account and data permission | Confirm team handles, regional eligibility and entry in this one track. Ask the CoinGecko plan owner to resolve the fixture retention question in the [security review](../hackathon/security-review.md). |
| Form submission | Paste the [prepared answers](../hackathon/submission.md) and actual user-owned links and handles. Submit through Superteam Earn and save the confirmation. |

## Judge checklist

| Requirement or criterion | Evidence |
| --- | --- |
| Working public experience and readable design | Signed-out [real case](https://sniffer.mmrzz.com/?case=ifcred9501am#deployer), real data, evidence drawer and PDF download. The [demo script](../hackathon/demo-script.md) puts the core walkthrough under 150 seconds. |
| Useful, original analytics | Case-level creator market history connects price and volume outcomes to documented creator actions. The study combines chain launch denominators with market follow-up. [Method and observed limits](../hackathon/methodology.md) |
| Meaningful CoinGecko use and credit | The case shows CoinGecko attribution next to the source metadata, dated charts and GeckoTerminal pool links. The replay and [README](../../README.md) identify the algorithms and endpoints. |
| Meaningful Solana use | The mint, creator, cohort and transfer evidence come from Solana reads. Public record [E-63](https://sniffer.mmrzz.com/api/cases/ifcred9501am/evidence/E-63?build_id=c2d8779f-d067-447d-b1ff-44042327726e) links to a funding transaction. |
| Public code, setup and screenshots | [Public repo](https://github.com/MzzuMrz/sniffer). The reviewed branch includes two real screenshots, example config, local demo and an offline replay. Judge-facing changes await publication. |
| Work during the window | [2 Dec market integration](https://github.com/MzzuMrz/sniffer/commit/35a56ed), [3 Dec study and chart UI](https://github.com/MzzuMrz/sniffer/commit/3fd9bb4), [9 Dec proof package](https://github.com/MzzuMrz/sniffer/commit/6d12fdc). The November case engine is credited as pre-existing. |
| Key handling | Redacted tests of public history, local refs and release files. [Security review](../hackathon/security-review.md) |

## Verified production state

The public frontend serves real cases via NestJS/Fastify, PostgreSQL, Redis/BullMQ, Helius and CoinGecko, behind Nginx and Cloudflare Tunnel. Anonymous reads of readiness, case, deployer and evidence returned 200. The signed-out browser opened the creator profile, CoinGecko charts and evidence. The actual deployed export for the verification case has **116 pages and 386 distinct evidence entries**. It still has the older emoji-to-question-mark PDF title and filename. The local review branch contains the corrected identity, evidence grouping and Executive/Forensic export paths. The submission video shows the deployed exporter.

The public study endpoint returns an explicit 404 for an absent picture, including the requested historical date. The [recorded trial JSON](https://sniffer.mmrzz.com/proof/study.json) remains available. The earlier Cloudflare-only instructions and Spanish proof reel are historical. [Archived 12 Dec guide](../hackathon/archive/guia-entrega-2026-12-12.pdf) · [Current architecture note](decisions/0043-long-tail-live-submission.md)

## Commands for the maintainer after approval

These commands document publication. The items below require a maintainer to run them with the approved revision and account access.

**Publish the reviewed source branch** after reviewing the exact staged files and confirming that ignored local assets and runtime configuration are outside the commit.

```sh
git switch feat/hackathon-ready
git status --short
git diff --check
git add -A -- README.md api/Dockerfile api/clients api/openapi api/src docs/backend docs/hackathon scripts/proof web/src web/test web/public/proof web/dist
git diff --cached --check
git diff --cached --stat
gitleaks git --staged --redact=100 .
git commit -m "docs: prepare the Long Tail judge package"
git push origin HEAD:feat/hackathon-ready
```

Use the [judge branch URL](https://github.com/MzzuMrz/sniffer/tree/feat/hackathon-ready) with the repository link. An authorized maintainer may update the default-branch README through the existing PR workflow after required checks pass. The live product already supplies a working evaluation link. Publishing the reviewed repository and video is independent of rolling out the local report changes.

**If the operator separately approves a live update**, use the existing Docker checkout and Compose project with its private env configuration and storage. Do not use the archived API-less Worker instructions for the live hostname. The following commands assume the checked-in Compose stack uses its default project name. If operations uses a different name, keep the deployed `-p` value.

```sh
git fetch origin feat/hackathon-ready
git switch feat/hackathon-ready
git pull --ff-only origin feat/hackathon-ready
pnpm --dir web install --frozen-lockfile
VITE_SITE_URL=https://sniffer.mmrzz.com pnpm --dir web build
docker compose --env-file api/.env -f deploy/tunnel/docker-compose.yml config --quiet
docker compose --env-file api/.env -f deploy/tunnel/docker-compose.yml up -d --build --no-deps --force-recreate api web
curl -fsS https://sniffer.mmrzz.com/api/ready
curl -fsS 'https://sniffer.mmrzz.com/api/cases/ifcred9501am/modules/deployer' | jq -e '.ok and (.meta.sources | index("coingecko") != null)'
```

**Publish the demo and form.** Use YouTube Studio, Loom or X to upload the local MP4, add its English captions if desired, and copy the viewable link. Open the link in a fresh signed-out window. Select Analytics, Data & Media, verify the project and team links, then submit through the official form.

## Reproduce the local checks

```sh
pnpm install:all
pnpm --dir api services:up
pnpm --dir api exec playwright install chromium
pnpm verify:hackathon
node scripts/proof/capture-live.mjs
python3 scripts/proof/render-live-demo.py
```

The last two commands use public production reads and create local review files. Install FFmpeg, Python with PyMuPDF and Pillow, and use macOS with the Samantha system voice for the supplied English render. Production builds and secrets were not modified during preparation. Review dates, video hashes and observed verification output are recorded with the local delivery artifacts.

## Verification record · 14 Dec 2026 UTC

- Clean-clone overlay of the reviewed files, Node **22.24.0**, pnpm **10.17.1**. Frozen API and web installs, API typecheck and lint, **72 focused API checks**, **138 web checks**, both builds, and the OpenAPI check passed. The full API suite subsequently passed **775 checks**. The final missing-study fallback assertion passed with the 12 targeted web checks.
- **6 Chromium integration checks**, static smoke at 1440 px and 375 px, and signed-out real case verification on desktop and mobile passed. The public case's deployed PDF opened successfully and the count of 386 printed aliases matched the count of unique aliases. The headline limits and dates were retained.
- The offline job replayed **eight recorded responses into four markets with zero network calls**. The published historical proof and source manifest verified. The Docker API image built locally. An exported copy of its effective allowlist contained 250 files and excluded env files, tests, raw live fixtures and Git metadata.
- Checked the public app, case and evidence links, historical JSON and PDF, official listing and public GitHub branch. Cleared 27 local document and screenshot links. Vite reports the existing size advisory for the main bundle. The report code is loaded as a separate chunk.

| Local artifact | Checked result | SHA-256 |
| --- | --- | --- |
| `output/long-tail/sniffer-live-demo.mp4` | 126.021 s, 1920 × 1080 H.264 and AAC, decoded and visually inspected | `8471db9bd4c0c4d7cbd0d071a7a2b0dd81205a5b09235c89950b1d63090e22b9` |
| `output/long-tail/sniffer-live-demo.en.vtt` | English timed captions | `9f8c9de4d07382afdd67da93596c3e394edbd645728195d423512f52c2197da1` |
| `output/long-tail/production-export.pdf` | Deployed build's 116-page PDF, 386 distinct citations | `7d81b73999beb455bab85b698d4d93109e316f01aa8dd941855cf7aeeada3521` |
