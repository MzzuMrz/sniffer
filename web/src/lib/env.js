/** True when the reader asked the OS for less motion. */
export const prefersReducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Current time as "YYYY-MM-DD HH:MM", UTC. */
export const utcMinute = () => new Date().toISOString().slice(0, 16).replace("T", " ");

/** Reads localStorage without failing where storage is blocked (private mode, sandboxed frames). */
export function readStored(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}

/** Writes localStorage; storage being unavailable means there is simply nothing to remember. */
export function writeStored(key, value) {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
}
