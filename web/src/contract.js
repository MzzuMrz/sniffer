/* The only door to the API contract. Components import from here, never from js/ directly, so going
   live means swapping mock-api.js for a fetch() client without touching the views. */
export { api } from "../js/mock-api.js";
export { A, EVIDENCE, MODULES, LEVELS, WATCH_RULES } from "../js/data.js";
