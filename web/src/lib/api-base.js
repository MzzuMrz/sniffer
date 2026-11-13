/* Where the page's API lives. Set before any client loads, in this order:
     1. globalThis.THREADLINE_API_BASE, when the page that serves the build sets it (an inline script);
     2. VITE_API_URL at build or dev time (`/api` behind the dev proxy, see vite.config.js).
   Neither: the page runs on the mock API, with the fictional case 0142 only. */
const fromBuild = import.meta.env?.VITE_API_URL;
if (typeof globalThis.THREADLINE_API_BASE !== "string" && typeof fromBuild === "string" && fromBuild !== "") {
  globalThis.THREADLINE_API_BASE = fromBuild;
}

/** True when the page talks to the real API (api/clients/http-api.js) instead of the mock. */
export const LIVE_API = typeof globalThis.THREADLINE_API_BASE === "string";
