# Sniffer · web

Landing and product for Sniffer, an onchain research tool. React 19, built with Vite. It runs on the
mock API (the fictional case 0142) or on the real API (`api/`), chosen when the page loads.

## Run it end to end (web + real API)

From the repository root, one command (needs Docker for Postgres and Redis):

```bash
pnpm dev            # demo mode: case 0142, no keys (npm start does the same)
pnpm dev:live       # real tokens: HELIUS_API_KEY in api/.env
pnpm dev:cases      # live, on the database with the ten labeled cases already built (no credits)
pnpm stop           # Postgres and Redis down
```

Open http://127.0.0.1:5180. The web proxies `/api` to the API on :8787, so the session cookie and the CSRF
token just work. Open any case with `?case=<id>`; paste a contract to build a new one (in live mode a new
token asks for a wallet: Phantom, Solflare or Backpack sign a message, never a transaction).

## Run the web alone (mock API)

```bash
pnpm install
pnpm dev        # http://127.0.0.1:5180, hot reload, on the mock
pnpm test       # Vitest + Testing Library, every flow against the mock API
pnpm build      # writes dist/
pnpm verify     # tests, then build: the check before committing
```

| Path | What it is |
| --- | --- |
| `js/data.js` | Fixture: case 0142 as the backend would store it, one payload per module. |
| `js/mock-api.js` | **The contract.** Implements the PRD's API (envelope, routes, module status, errors) in the browser with simulated latency. Replace each method body with a `fetch()` to the real route to go live. |
| `src/contract.js` | The only place the app imports the contract from. Picks the client: `api/clients/http-api.js` when an API base is set (`VITE_API_URL`, or `THREADLINE_API_BASE` before the bundle loads), the mock otherwise. |
| `src/lib/api-base.js`, `src/lib/wallet.js` | Where the API lives; wallet sign-in (signMessage only) and, on a phone, links that reopen the page inside Phantom or Solflare. |
| `src/lib/signals.js` | The case in short, derived from the modules in the shape of `GET /cases/{id}/signals` (C26): what looks off, fine or unchecked, with levels and evidence; never a score. |
| `src/lib/track.js` | Anonymous funnel events (`POST /events`, C32): a visit id in memory only, no cookie, no storage; nothing on the mock. |
| `src/lib/errors.js` | The one action an error offers (sign in, try again, or none). |
| `src/hooks/useInvestigate.js` | A contract field (the gate's and the desk's): busy, the error, sign in and ask again. |
| `src/App.jsx` | The page: the gate (contract first, example case, recent cases, the cluster game, principles), then the case in short and the case file. |
| `src/components/CaseSimple.jsx` | The case in short above the case file: signals, holder map, timeline (`web/mockups/case-simple.html`, variant 3). |
| `public/og-sniffer.png` | The link-preview image (the film's title frame); the server adds its absolute URL. |
| `src/hooks/useCaseApp.js` | Case state: the open case (its id comes from the API, or `?case=`), module status stream, loading the current module, wallet, notes, snapshots, shared view, watches, alerts. Every failure becomes a message. |
| `src/views/` | One component per module, rendered from its payload. |
| `src/components/` | Brand (ASCII mark, wordmark), landing sections, spot the cluster, case shell, evidence drawer, shared pieces. |
| `src/styles.css` | All styles (one black theme, JetBrains Mono, states encoded by shape). |
| `test/` | Contract adapter tests and end-to-end flows in jsdom. |
| `dist/` | Build output: a static site, ready to deploy (Vercel, Netlify, GitHub Pages). Regenerate with `pnpm build`. |
| `hero-variants.html` | Four ASCII animation studies for the hero mark (variant D shipped). Standalone, not part of the build. |

## The contract stays as two classic scripts

The backend treats `js/data.js` and `js/mock-api.js` as the source of truth, so they are not rewritten for the
build: they still declare globals, with no `import` or `export`. A small plugin in `vite.config.js` turns them into
ES modules when Vite loads them: it exports every top-level declaration and gives `mock-api.js` the names
`data.js` declares. Edit them as before; a new top-level `const` in `data.js` is exported on its own.
`test/contract.test.js` checks that both files stay classic scripts and that the app gets the real mock.

`dist/` uses relative paths, so it can be served from any folder (`python -m http.server` in `dist/` works). Opening
`index.html` from disk does not: module scripts need http.

All tokens, addresses and accounts in the mockup are fictional.

## Hackathon hosting (Cloudflare Workers)

`wrangler.jsonc` explicitly serves `dist/` as a static SPA on the existing Worker `sniffer`.
Workers Builds uses root `web`, build `pnpm run build`, deploy `npx wrangler deploy`.
Leave `VITE_API_URL` unset: this release serves the fictional interactive case and the dated proof
package, without an API, provider credentials or background jobs. Set `VITE_SITE_URL=https://sniffer.mmrzz.com`
in the Cloudflare build environment for absolute social preview URLs.

The release steps and submission requirements are in
[`docs/backend/hackathon-release.md`](../docs/backend/hackathon-release.md).
Only merge to `main` after approval: Workers Builds publishes pushes to that branch.
