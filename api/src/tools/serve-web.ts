import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import { extname } from "node:path";

/**
 * Serves web/dist as a static site. With `swap`, js/mock-api.js is answered with
 * api/clients/http-api.js, so the unchanged site talks to the API. web/ is only read.
 */
export const WEB_DIST = new URL("../../../web/dist/", import.meta.url);
export const HTTP_CLIENT = new URL("../../clients/http-api.js", import.meta.url);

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
  swap: boolean;
  port: number;
  host: string;
  /** JavaScript appended to js/data.js as served (the e2e test applies the closed list of differences). */
  appendToData?: string;
}): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? "/").split("?")[0] ?? "/");
    const file = path === "/" ? "index.html" : path.slice(1);
    if (file.includes("..")) {
      res.writeHead(400).end();
      return;
    }
    const source = options.swap && file === "js/mock-api.js" ? HTTP_CLIENT : new URL(file, WEB_DIST);
    readFile(source).then(
      read =>
        res
          .writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream", "cache-control": "no-store" })
          .end(file === "js/data.js" && options.appendToData !== undefined ? Buffer.concat([read, Buffer.from(options.appendToData)]) : read),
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
