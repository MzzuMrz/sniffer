/* The case index: the order a case is read in (the answer, then the investigation that supports it,
   then the tools), each node's kind and its catalog number. Defined here, not in the contract:
   js/data.js keeps the API's order, the tour walks that one. */
import { MODULES } from "../contract.js";

const ORDER = [
  ["summary", "ANS"],
  ["overview", "INV"], ["holders", "INV"], ["security", "INV"], ["deployer", "INV"], ["funding", "INV"], ["social", "INV"],
  ["watchlists", "ACT"], ["cases", "ACT"]
];

/** Answer and investigation nodes are numbered like a catalog (01.–07.); the tools are not. */
export const NODES = ORDER.map(([id, kind], i) => ({
  ...MODULES.find(m => m.id === id),
  kind,
  num: kind === "ACT" ? "" : String(i + 1).padStart(2, "0")
}));

export const nodeOf = id => NODES.find(n => n.id === id) ?? null;

/** "02. holders", or "watchlists" for a tool. */
export const nodeLabel = n => (n.num ? `${n.num}. ${n.id}` : n.id);

/** A node's status as one glyph in a 1ch cell, drawn only while the node is not simply read: a read
    node needs no mark (step 8). */
export const GLYPH = { partial: "◧", building: "▒", queued: "□", failed: "×" };

/* The contract numbers modules in its own order ("derived from modules 01-06"); the index numbers
   them in the reading order. A text that names modules by number is said in the index's numbers. */
const byOldNumber = n => nodeOf(MODULES[Number(n) - 1]?.id);
export function inIndexTerms(text) {
  return String(text).replace(/\bmodules? (\d\d)\s*[-–]\s*(\d\d)\b/gi, (all, a, b) => {
    const from = byOldNumber(a), to = byOldNumber(b);
    return from?.num && to?.num ? `${from.num}.–${to.num}.` : all;
  });
}

export const TERMINAL = ["ready", "partial", "failed"];
const readable = s => s === "ready" || s === "partial";

/** Where a case opens without a hash: the first node it can already show, else the overview. */
export function firstReadable(statuses) {
  return NODES.find(n => readable(statuses?.[n.id]))?.id ?? "overview";
}
