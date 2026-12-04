/* The survival study's picture and the tokens behind a figure (C34). Public reads: no wallet, no session.
   The mock has no study (its contract is the demo case alone): there the page says where it runs. */
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../contract.js";

export const STUDY_AVAILABLE = typeof api.getLaunchSurvival === "function";

/** @returns {{ state: "unavailable" | "loading" | "ready" | "none" | "error", picture: object | null, message: string }} */
export function useStudyPicture(at) {
  const [result, setResult] = useState(() => ({ state: STUDY_AVAILABLE ? "loading" : "unavailable", picture: null, message: "" }));
  useEffect(() => {
    if (!STUDY_AVAILABLE) return undefined;
    let alive = true;
    setResult(r => ({ ...r, state: r.picture ? "ready" : "loading" }));
    api.getLaunchSurvival(at || undefined).then(
      res => {
        if (!alive) return;
        if (res.ok) setResult({ state: "ready", picture: res.data, message: "" });
        else setResult({ state: res.error?.code === "not_found" ? "none" : "error", picture: null, message: res.error?.message || "" });
      },
      () => { if (alive) setResult({ state: "error", picture: null, message: "The study could not be read." }); }
    );
    return () => { alive = false; };
  }, [at]);
  return result;
}

/**
 * The followed tokens behind a figure, page by page. `filter` null: nothing asked yet.
 * @param {{ launchpad?: string, outcome?: string, deployers?: string } | null} filter
 */
export function useStudyTokens(filter) {
  const [items, setItems] = useState([]);
  const [next, setNext] = useState(null);
  const [state, setState] = useState("idle");
  const asked = useRef(0);
  /* The filter by value: a new object with the same fields asks nothing again. */
  const key = filter ? JSON.stringify(filter) : "";

  const load = useCallback((cursor, append) => {
    if (!STUDY_AVAILABLE || !key) return;
    const ticket = ++asked.current;
    setState("loading");
    api.listStudyTokens({ ...JSON.parse(key), limit: 20, ...(cursor ? { cursor } : {}) }).then(
      res => {
        if (ticket !== asked.current) return;
        if (!res.ok) { setState("error"); return; }
        setItems(prev => (append ? [...prev, ...res.data.items] : res.data.items));
        setNext(res.data.next_cursor);
        setState("ready");
      },
      () => { if (ticket === asked.current) setState("error"); }
    );
  }, [key]);

  useEffect(() => {
    setItems([]);
    setNext(null);
    load(null, false);
  }, [load]);

  return { items, state, more: next ? () => load(next, true) : null };
}
