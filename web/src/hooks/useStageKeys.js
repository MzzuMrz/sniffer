/* The stage's keys. A single-key shortcut never acts inside a field or with Ctrl, Meta or Alt, never
   takes a key the browser already uses (arrows and Space scroll), and the reader can turn them all off
   (WCAG 2.1.4). Escape always works: it is not a character key, and it closes what is on top. */
import { useEffect, useRef } from "react";

const FIELD = "input, textarea, select, [contenteditable='true'], [contenteditable='']";
/* Signs that many layouts only type with Option or AltGr (a Spanish keyboard's [ and ]): the sign
   counts, the modifier that made it does not. Ctrl and Meta still never reach a shortcut. */
const SIGN = /^[[\]/?]$/;
/* Held down, only a walk repeats: a held w must not toggle the watch five times. */
const REPEATS = new Set(["j", "k"]);

function modified(e) {
  if (e.metaKey) return true;
  const altGraph = typeof e.getModifierState === "function" && e.getModifierState("AltGraph");
  if (SIGN.test(e.key) && (altGraph || (e.altKey && !e.ctrlKey))) return false;
  return e.ctrlKey || e.altKey;
}

/**
 * @param {Record<string, (e: KeyboardEvent) => void>} keys  by KeyboardEvent.key ("j", "G", "?", "[")
 * @param {{ enabled: boolean, onEscape: () => boolean }} options  onEscape answers whether it closed something
 */
export function useStageKeys(keys, { enabled, onEscape }) {
  const latest = useRef({ keys, enabled, onEscape });
  useEffect(() => { latest.current = { keys, enabled, onEscape }; });

  useEffect(() => {
    const onKey = e => {
      if (e.defaultPrevented || e.isComposing) return;
      const { keys: map, enabled: on, onEscape: escape } = latest.current;
      if (e.key === "Escape") {
        if (escape()) e.preventDefault();
        return;
      }
      if (!on || modified(e)) return;
      if (e.target instanceof Element && e.target.closest(FIELD)) return;
      const run = map[e.key];
      if (!run) return;
      if (e.repeat && !REPEATS.has(e.key)) { e.preventDefault(); return; }
      e.preventDefault();
      run(e);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}
