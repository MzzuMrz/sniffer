# Threadline · web

Landing and clickable product mockup for Threadline, an onchain research tool. React 19, built with Vite.

```bash
pnpm install
pnpm dev        # http://localhost:5173, hot reload
pnpm test       # Vitest + Testing Library, every flow against the mock API
pnpm build      # writes dist/
pnpm verify     # tests, then build: the check before committing
```

| Path | What it is |
| --- | --- |
| `js/data.js` | Fixture: case 0142 as the backend would store it, one payload per module. |
| `js/mock-api.js` | **The contract.** Implements the PRD's API (envelope, routes, module status, errors) in the browser with simulated latency. Replace each method body with a `fetch()` to the real route to go live. |
| `src/contract.js` | The only place the app imports the contract from. |
| `src/App.jsx` | The page: landing, the cluster game, the case file, principles. |
| `src/hooks/useCaseApp.js` | Case state: module status stream, loading the current module, notes, snapshots, shared view, watches, alerts. |
| `src/hooks/useTour.js` | The guided tour, clocked on the audio loop. |
| `src/views/` | One component per module, rendered from its payload. |
| `src/components/` | Brand (ASCII mark, wordmark), landing sections, spot the cluster, case shell, evidence drawer, shared pieces. |
| `src/styles.css` | All styles (one black theme, JetBrains Mono, states encoded by shape). |
| `audio/tour_loop.mp3` | 15 s, 128 BPM loop for the tour, made by `films/modules/loop.py`. |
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
`index.html` from disk does not: module scripts and the tour's audio need http.

All tokens, addresses and accounts in the mockup are fictional.
