import type { SavedCase } from "../../presenters/context.js";
import type { CaseView } from "../view.js";
import { W } from "./grain.js";

/**
 * The saved view of case 0142, as data.js draws it: the node keys and positions of the holder map,
 * the wallet the investigation is about and the names of the links. Presentation state only.
 */
const node = (address: string, key: string, x: number, y: number) => ({ address, key, x, y });

export const GRAIN_VIEW: CaseView = {
  focus: [W.subject],
  nodes: [
    node(W.pool, "pool", 105, 110),
    node(W.cex, "cex", 100, 285),
    node(W.b7, "b7", 255, 385),
    node(W.c22, "c22", 95, 405),
    node(W.d6, "d6", 255, 60),
    node(W.a48, "a48", 375, 52),
    node(W.w3, "w3", 330, 225),
    node(W.subject, "subj", 485, 150),
    node(W.w2, "w2", 600, 245),
    node(W.w4, "w4", 680, 355),
    node(W.funder, "funder", 470, 335),
    node(W.deployer, "dep", 330, 400),
    node(W.inter, "inter", 670, 105),
  ],
  links: [
    { from: W.funder, to: W.subject, id: "f-subj" },
    { from: W.funder, to: W.w2, id: "f-w2" },
    { from: W.funder, to: W.w3, id: "f-w3" },
    { from: W.w2, to: W.w4, id: "w2-w4" },
    { from: W.w2, to: W.inter, id: "w2-inter" },
    { from: W.deployer, to: W.funder, id: "dep-f" },
    { from: W.b7, to: W.c22, id: "b7-c22" },
  ],
};

/**
 * The user's saved cases in the demo, as the case store keeps them. 0139 and 0128 are earlier
 * investigations of the same user; their counts come from their own builds, not from this case.
 */
export const GRAIN_SAVED_CASES: SavedCase[] = [
  { number: "0142", symbol: "GRAIN", opened_at: "2026-03-14T09:20:00Z", last_read_at: "2026-10-19T14:22:00Z", status: "open", evidence_items: null, notes: 0 },
  { number: "0139", symbol: "BRINE", opened_at: "2026-02-24T11:05:00Z", last_read_at: "2026-03-02T16:40:00Z", status: "closed", evidence_items: 9, notes: 2 },
  { number: "0128", symbol: "MOSS", opened_at: "2026-01-11T18:30:00Z", last_read_at: "2026-01-15T08:10:00Z", status: "archived", evidence_items: 12, notes: 4 },
];
