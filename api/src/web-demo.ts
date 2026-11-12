import { serveWeb } from "./tools/serve-web.js";

/**
 * `pnpm web:demo`: web/dist on http://127.0.0.1:5180 with http-api.js in place of mock-api.js.
 * The API has to be running (`pnpm dev`). WEB_PORT and WEB_HOST change where it listens.
 */
const host = process.env["WEB_HOST"] ?? "127.0.0.1";
const port = Number(process.env["WEB_PORT"] ?? "5180");
const { url } = await serveWeb({ swap: true, port, host });
console.log(`web/dist with http-api.js on ${url} (API expected on http://${host}:8787)`);
