import { serveWeb } from "./tools/serve-web.js";

/**
 * `pnpm web:demo`: the built site (web/dist) on http://127.0.0.1:5180, talking to the API on :8787
 * (`pnpm dev` has to be running). WEB_PORT, WEB_HOST and API_BASE change where things are. For
 * development with live reload, `scripts/dev.sh` at the repository root runs both and the Vite server.
 */
const host = process.env["WEB_HOST"] ?? "127.0.0.1";
const port = Number(process.env["WEB_PORT"] ?? "5180");
const apiBase = process.env["API_BASE"] ?? `http://${host}:8787`;
const { url } = await serveWeb({ port, host, apiBase });
console.log(`web/dist on ${url}, talking to the API on ${apiBase}`);
