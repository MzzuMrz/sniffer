/* Whether a media query matches now, kept in step as the window changes. False where there is no
   matchMedia (tests, old browsers): the narrow layout is the safe default. */
import { useEffect, useState } from "react";

const query = q => (typeof matchMedia === "function" ? matchMedia(q) : null);

/** @param {string} q  e.g. "(min-width: 1100px)" */
export function useMedia(q) {
  const [on, setOn] = useState(() => Boolean(query(q)?.matches));
  useEffect(() => {
    const m = query(q);
    if (!m) return undefined;
    const sync = () => setOn(m.matches);
    sync();
    m.addEventListener("change", sync);
    return () => m.removeEventListener("change", sync);
  }, [q]);
  return on;
}
