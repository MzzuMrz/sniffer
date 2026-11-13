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

export default defineConfig({
  base: "./",
  plugins: [contractModules(), react()],
  test: {
    environment: "jsdom",
    setupFiles: ["./test/setup.js"]
  }
});
