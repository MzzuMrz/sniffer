import { T } from "../components/Addr.jsx";
import { useState } from "react";
import { St, GapList, Evs } from "../components/ui.jsx";

/**
 * A module that is still building, or failed. The region's head and meta line already say which
 * module and in what state; this says what that means and, while it builds, draws a dotted skeleton.
 * A failed one offers to read the case again where the API can (`onRebuild`, C30).
 */
export function BuildingView({ status, message, onRebuild, note }) {
  if (status === "failed") {
    return (
      <>
        <p className="mod-sub">This module could not be read on this attempt. The other modules are not affected; reading the case again retries it.</p>
        {message ? <p className="mod-sub">{message}</p> : null}
        {onRebuild ? <button className="btn ghost small" type="button" id="rebuild-btn" onClick={onRebuild}>Read this case again</button> : null}
        {note ? <p className="mod-sub" id="rebuild-note" role="status">{note}</p> : null}
      </>
    );
  }
  const what = status === "queued" ? "is waiting for a worker" : "is reading its sources";
  return (
    <>
      <p className="mod-sub">This module {what}. The other modules keep loading, and this one opens on its own when it is ready.</p>
      <Skeleton />
    </>
  );
}

/** Dotted lines where a module's content will be. */
export function Skeleton() {
  return (
    <div className="skel" aria-hidden="true">
      {["72%", "54%", "80%", "38%", "66%"].map(width => <i key={width} style={{ width }} />)}
    </div>
  );
}

/* Views that already list their gaps, partial ones included. */
const LISTS_OWN_GAPS = new Set(["overview", "summary"]);

/**
 * What a loaded module could not read or check, said once. `notRead`: how many parts a partial read
 * left out; `elsewhere`: the contract keeps them in the summary; `block`: whether the end of the module
 * lists them (the meta line's ↓ goes there).
 */
export function gapsOf({ id, status, data }) {
  const all = Array.isArray(data?.gaps) ? data.gaps : [];
  const partial = status === "partial" ? all.filter(g => g.tag === "partial") : [];
  const elsewhere = status === "partial" && !Array.isArray(data?.gaps) && id !== "summary";
  const own = LISTS_OWN_GAPS.has(id);
  const items = own ? [] : [...partial.map(g => ({ ...g, tag: "not read" })), ...all.filter(g => g.tag !== "partial")];
  return { notRead: partial.length, elsewhere, items, block: items.length > 0 || elsewhere };
}

/** The end of a module: what it could not read or check, or where the contract lists it. Never hidden. */
export function ModuleGaps({ view, onPick }) {
  const { items, elsewhere, block } = gapsOf(view);
  if (!block) return null;
  return (
    <div className="panel gaps" id="module-gaps" tabIndex={-1}>
      <span className="label">Still to check</span>
      {items.length ? <GapList items={items} /> : null}
      {elsewhere ? (
        <p className="mod-sub">
          {"What this module could not read is listed in the summary, under Still to check: "}
          <button className="link" type="button" onClick={() => onPick("summary")}>01. summary</button>
        </p>
      ) : null}
    </div>
  );
}

const LEVEL_WORD = { fact: "Facts", indication: "Indications", hypothesis: "Hypotheses", weak: "Weak links" };

/** One finding: its line and its evidence. What it means, or what else could explain it, on demand: the
    answer reads as its findings first (step 8, second pass). */
function SumItem({ item, withWhy }) {
  const [open, setOpen] = useState(false);
  const why = withWhy && item.why;
  return (
    <div className="sum-item">
      <T>{item.text}</T><Evs ids={item.ev} />
      {why ? <>{" "}<button className="link sum-why" type="button" aria-expanded={open} onClick={() => setOpen(o => !o)}>{open ? "hide" : "why"}</button></> : null}
      {why && open ? <p className="why2"><T>{item.why}</T></p> : null}
    </div>
  );
}

/** Facts / indications / hypotheses, shared by the summary and the shared view. */
export function SummaryBlocks({ blocks, withWhy }) {
  return (
    <div className="sum-cols">
      {blocks.map(b => (
        <div className="panel" key={b.title} data-level={b.level}>
          {/* The level's line and color say it; the word is said once, with how many lines it holds. */}
          {/* One name per mark: the level's own word ("facts"), whatever title the contract gives the block. */}
          <span className="label"><St kind={b.level}>{`${LEVEL_WORD[b.level] || b.title} · ${b.items.length}`}</St></span>
          {b.items.map(i => <SumItem key={i.text} item={i} withWhy={withWhy} />)}
        </div>
      ))}
    </div>
  );
}
