# Threadline · web

Landing and clickable product mockup for Threadline, an onchain research tool. Static HTML, no build step.

| File | What it is |
| --- | --- |
| `index.html` | Markup only: landing, the spot-the-cluster game and the app shell. Used as the Claude artifact page. |
| `styles.css` | All styles (one black theme, JetBrains Mono, states encoded by shape). |
| `js/data.js` | Fixture: case 0142 as the backend would store it, one payload per module. |
| `js/mock-api.js` | **The contract.** Implements the PRD's API (envelope, routes, module status, errors) in the browser with simulated latency. Replace each method body with a `fetch()` to the real route to go live. |
| `js/views.js` | Renders each module from its payload. |
| `js/app.js` | Shell: module status in the nav, evidence drawer, notes, snapshots, shared view, watches. |
| `js/brand.js`, `js/spot.js`, `js/tour.js` | ASCII mark and wordmark, the cluster game, the guided tour. |
| `audio/tour_loop.mp3` | 15 s, 128 BPM loop for the tour, made by `films/modules/loop.py`. |
| `dist/` | The same page as a standalone site, ready to deploy (Vercel, Netlify, GitHub Pages). |
| `hero-variants.html` | Four ASCII animation studies for the hero mark (variant D shipped). |

`dist/index.html` is `index.html` wrapped in a document skeleton (doctype and meta tags, `</head><body>` after the
`styles.css` link, `</body></html>` at the end); `dist/` also carries copies of `styles.css`, `js/` and `audio/`.
Edit the sources at the top level and regenerate `dist/`.

All tokens, addresses and accounts in the mockup are fictional.
