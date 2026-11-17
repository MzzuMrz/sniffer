/* What people do on the page, counted without knowing who they are (contract-changes.md C32, ADR 0030):
   a closed list of event names, a few small props, and a visit id that lives only in this page's
   memory. No cookie, no storage, no case id, no mint, no wallet. Sent in small batches to the API's
   POST /events; on the mock (no such route) nothing is sent. */
import { api } from "../contract.js";

const FLUSH_MS = 5000;
const MAX_BATCH = 20;

/** A random id for this page load: lowercase letters and digits, never stored. */
function visitId() {
  const bytes = new Uint8Array(12);
  try {
    crypto.getRandomValues(bytes);
  } catch {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return [...bytes].map(b => (b % 36).toString(36)).join("") + Date.now().toString(36).slice(-4);
}

const state = { visit: visitId(), queue: [], timer: null, mode: () => "live" };
const enabled = () => typeof api.recordEvents === "function";

/** Whether the events describe the example case or a real one (set by the page). */
export function setTrackMode(getMode) {
  state.mode = getMode;
}

function flush({ beacon = false } = {}) {
  clearTimeout(state.timer);
  state.timer = null;
  while (state.queue.length > 0) {
    const events = state.queue.splice(0, MAX_BATCH);
    /* Never in the way: a failed send is dropped, the page does not care. */
    Promise.resolve(api.recordEvents({ visit: state.visit, mode: state.mode() === "demo" ? "demo" : "live", events }, { beacon })).catch(() => undefined);
  }
}

/**
 * Counts one event. `props`: at most a few small values (a module id, an error code, a duration in ms),
 * never anything that names a case, a token or a wallet.
 * @param {string} name  one of the names POST /events accepts
 * @param {Record<string, string | number | boolean>} [props]
 */
export function track(name, props) {
  if (!enabled()) return;
  state.queue.push(props ? { name, props } : { name });
  if (state.queue.length >= MAX_BATCH) flush();
  else if (!state.timer) state.timer = setTimeout(flush, FLUSH_MS);
}

if (typeof addEventListener === "function") {
  /* Leaving the page: what is queued goes as a beacon, which the browser sends even as it unloads. */
  addEventListener("pagehide", () => flush({ beacon: true }));
}

/** For tests: what is queued, and a way to send it now. */
export const trackState = { queued: () => [...state.queue], flush, visit: () => state.visit };
