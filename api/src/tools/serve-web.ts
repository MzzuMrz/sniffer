import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { extname } from "node:path";

/**
 * Serves web/dist (the React build) as a static site. With `apiBase`, the page talks to that API: an
 * inline script sets THREADLINE_API_BASE before the bundle loads (web/src/lib/api-base.js), unless the
 * page already set it. With `initScript`, that script runs first too (the e2e test's fixture hook).
 * web/ is only read.
 */
export const WEB_DIST = new URL("../../../web/dist/", import.meta.url);

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".mp3": "audio/mpeg",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

export function serveWeb(options: {
  port: number;
  host: string;
  /** The API the page calls; omitted, the page runs on the mock. */
  apiBase?: string;
  /** JavaScript run before the bundle (the e2e test sets the fixture hook with it). */
  initScript?: string;
}): Promise<{ server: Server; url: string }> {
  const head = [
    options.apiBase === undefined ? "" : `if (typeof globalThis.THREADLINE_API_BASE !== "string") globalThis.THREADLINE_API_BASE = ${JSON.stringify(options.apiBase)};`,
    options.initScript ?? "",
  ].join("\n");
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
    /* A page's address (/launchpads) gets the app, as nginx's try_files and Vercel's routes give it. */
    const file = path === "/" || extname(path) === "" ? "index.html" : path.slice(1);
    if (file.includes("..")) {
      res.writeHead(400).end();
      return;
    }
    readFile(new URL(file, WEB_DIST)).then(
      read => {
        const body = file === "index.html" && head.trim() !== "" ? Buffer.from(read.toString("utf8").replace("<head>", `<head>\n<script>${head}</script>`)) : read;
        res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" }).end(body);
      },
      () => res.writeHead(404).end(),
    );
  });
  return new Promise(resolve =>
    server.listen(options.port, options.host, () => {
      const address = server.address();
      const port = typeof address === "object" && address !== null ? address.port : options.port;
      resolve({ server, url: `http://${options.host}:${port}` });
    }),
  );
}
