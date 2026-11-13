/* The only door to the API contract. Components import from here, never from js/ directly.
   The client is chosen when the page loads: the real API (api/clients/http-api.js, same methods and
   envelope as the mock) when an API base is configured (lib/api-base.js), the mock otherwise. */
import { LIVE_API } from "./lib/api-base.js";
import { api as mockApi } from "../js/mock-api.js";
import { api as httpApi } from "../../api/clients/http-api.js";
import { A, EVIDENCE, FIXTURE, MODULES, LEVELS, WATCH_RULES } from "../js/data.js";

/* Test hook: the backend's browser test sets the fixture to what its engine derives before the page
   renders (presenters/grain-differences.ts). Nothing sets it in a normal page. */
if (typeof globalThis.THREADLINE_PATCH_FIXTURE === "function") globalThis.THREADLINE_PATCH_FIXTURE({ FIXTURE, EVIDENCE });

export const api = LIVE_API ? httpApi : mockApi;
export const LIVE = LIVE_API;
export { A, EVIDENCE, MODULES, LEVELS, WATCH_RULES };
