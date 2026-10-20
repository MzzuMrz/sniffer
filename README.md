# Threadline · web

Landing and clickable product mockup for Threadline, an onchain research tool. Static HTML, no build step.

| File | What it is |
| --- | --- |
| `dist/index.html` | Standalone page, ready to deploy (Vercel, Netlify, GitHub Pages). |
| `index.html` | The same page as a fragment without `<html>`/`<head>`, used for the Claude artifact. |
| `hero-variants.html` | Four ASCII animation studies for the hero mark (variant D shipped). |

`dist/index.html` is `index.html` wrapped in a document skeleton: doctype and meta tags before the first
`</style>`, then `</head><body>`, and `</body></html>` at the end. Edit `index.html` and regenerate `dist/`.

All tokens, addresses and accounts in the mockup are fictional.
