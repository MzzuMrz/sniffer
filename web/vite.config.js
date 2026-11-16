import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/* The API contract (js/data.js + js/mock-api.js) stays as two classic scripts that declare globals:
   the backend reads them as the source of truth, so they are not edited for the build. This plugin
   turns them into ES modules on the fly: every top-level declaration is exported, and mock-api.js
   imports what data.js declares. Imports and exports are appended (imports hoist), so line numbers
   in the browser match the files on disk. */
const DATA = fileURLToPath(new URL("js/data.js", import.meta.url));
const API = fileURLToPath(new URL("js/mock-api.js", import.meta.url));
/* The real API's browser client: a classic script too (api/clients/http-api.js, tested by the backend). */
const HTTP_CLIENT = fileURLToPath(new URL("../api/clients/http-api.js", import.meta.url));
const REPO = fileURLToPath(new URL("..", import.meta.url));
const TOP_LEVEL = /^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;
const declared = code => [...code.matchAll(TOP_LEVEL)].map(m => m[1]);

function contractModules() {
  return {
    name: "threadline-contract-modules",
    enforce: "pre",
    transform(code, id) {
      const file = id.split("?")[0];
      if (file === DATA) {
        return { code: `${code}\nexport { ${declared(code).join(", ")} };\n`, map: null };
      }
      if (file === HTTP_CLIENT) return { code: `${code}\nexport { api };\n`, map: null };
      if (file === API) {
        this.addWatchFile(DATA);
        const own = declared(code);
        const shared = declared(readFileSync(DATA, "utf8")).filter(n => !own.includes(n));
        return { code: `${code}\nimport { ${shared.join(", ")} } from "./data.js";\nexport { ${own.join(", ")} };\n`, map: null };
      }
      return null;
    }
  };
}

/* `pnpm dev` with VITE_API_URL=/api (scripts/dev.sh): the page and the API share one origin through this
   proxy, so the session cookie (SameSite=Lax) and the CSRF header need nothing else. */
const API_TARGET = process.env.THREADLINE_API_TARGET ?? "http://127.0.0.1:8787";

export default defineConfig({
  base: "./",
  plugins: [contractModules(), react()],
  server: {
    host: "127.0.0.1",
    port: 5180,
    strictPort: true,
    fs: { allow: [REPO] },
    proxy: { "/api": { target: API_TARGET, rewrite: path => path.replace(/^\/api/, "") } }
  },
  test: {
    environment: "jsdom",
    /* Whole flows against the mock's simulated latency: a loaded machine needs more than the default 5 s. */
    testTimeout: 15000,
    setupFiles: ["./test/setup.js"]
  }
});
