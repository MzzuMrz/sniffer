/* Every wallet on the page can be copied whole: a click on its short form (`5Lf1…a9F3`) puts the whole
   address on the clipboard. The forms come from the case's address book (lib/addresses.js). */
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { joinBooks, splitWallets } from "../lib/addresses.js";
import { AddressTooltip } from "./AddressTooltip.jsx";

export const AddressBook = createContext({});
export const useAddressBook = () => useContext(AddressBook);

/** The case's book: the books of every module read in this case, joined; a new case starts empty. */
export function useCaseBook(app) {
  const [books, setBooks] = useState({ id: null, book: {} });
  const more = app.view && !app.view.building ? app.view.data?.addresses : null;
  useEffect(() => {
    setBooks(b => {
      const base = b.id === app.caseId ? b.book : {};
      const next = joinBooks(base, more);
      return b.id === app.caseId && next === base ? b : { id: app.caseId, book: next };
    });
  }, [app.caseId, more]);
  return books.id === app.caseId ? books.book : {};
}

/** Copies `text`; where the clipboard is blocked, says so and leaves the address in the tooltip. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** One wallet: its short form, a click away from its whole address. */
export function Wallet({ short, full }) {
  const [state, setState] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async e => {
    e.stopPropagation();
    if (e.type === "keydown") {
      if (e.key !== "Enter" && e.key !== " ") return;
      e.preventDefault();
    }
    const ok = await copyText(full);
    setState(ok ? "copied" : "blocked");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState(null), 1400);
  };
  return (
    /* A span, not a button: a button sits in the line as a block, and the line may break right before the
       comma after it. The role, the focus and the keys make it a button all the same. */
    <AddressTooltip address={full}>
      <span role="button" tabIndex={0} className="wallet-copy" data-state={state || undefined}
        aria-label={`${short}, ${state === "copied" ? "whole address copied" : state === "blocked" ? "the browser blocked the copy" : "copy the whole address"}`}
        onClick={copy} onKeyDown={copy}>
        {short}
        {/* Seen, not announced: the page keeps one live line; the button's own name says it was copied. */}
        <span className="wallet-said" aria-hidden="true">{state === "copied" ? "copied" : state === "blocked" ? "copy blocked" : ""}</span>
      </span>
    </AddressTooltip>
  );
}

/** A text with every wallet it names made copyable. Anything that is not a string passes through. */
export function T({ children }) {
  const book = useAddressBook();
  if (typeof children !== "string") return children ?? null;
  const parts = splitWallets(children, book);
  if (parts.length === 1 && typeof parts[0] === "string") return children;
  return parts.map((p, i) => (typeof p === "string" ? p : <Wallet key={i} short={p.short} full={p.full} />));
}
