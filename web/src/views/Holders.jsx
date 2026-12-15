/* 03. holders: who holds the supply, and which wallets are tied, drawn as a hypertext map. The layout is
   lib/holder-map.js (shared with the PDF): each set of linked wallets is a tree read left to right from
   its hub, its wires drawn as `tree` draws them, so no wire crosses a window or another branch. Each
   holder is a window: its address, its role and its share, the share also as a bar in the supply bar's
   own fills. Each wire carries its reason written on its branch and its evidence level in the thread's
   grammar: the line's shape (solid, dashed, dotted, sparse) and its color (white a fact, amber not proven
   yet, dim a weak link). The link being read is the thread pulled: cyan, wire and both windows. Its
   evidence is read through the API, never from the fixture, and listed under "why this connection". */
import { T, copyText, useAddressBook } from "../components/Addr.jsx";
import { AddressTooltip } from "../components/AddressTooltip.jsx";
import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { St, Ev, KV, Tag } from "../components/ui.jsx";
import { layoutHolderMap, SCREEN } from "../lib/holder-map.js";
import { splitWallets } from "../lib/addresses.js";

const LEVELS = ["fact", "indication", "hypothesis", "weak"];
const path = pts => pts.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");

function Connection({ link, selected, onSelect }) {
  const book = useAddressBook();
  const addresses = splitWallets(link.title, book).filter(part => typeof part !== "string").map(part => part.full);
  return (
    <AddressTooltip address={addresses.join("\n")} hint="Open this connection">
      <button type="button" data-link={link.id} aria-pressed={link.id === selected} onClick={() => onSelect(link.id)}>
        <span>{link.title}</span><St kind={link.level}>{link.level}</St>
      </button>
    </AddressTooltip>
  );
}

/** A holder as a window: its name, then its role and share, over a bar as long as its share. A click on
    it copies the wallet's whole address, when the case's address book has it (C01). */
function Window({ b, on, m, full }) {
  const base = b.y + m.padY + m.size * 0.8;
  const [said, setSaid] = useState("");
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    setSaid((await copyText(full)) ? "copied" : "copy blocked");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setSaid(""), 1400);
  };
  const act = full ? {
    role: "button", tabIndex: 0, "aria-label": `${b.name}, ${said === "copied" ? "whole address copied" : "copy the whole address"}`, onClick: copy,
    onKeyDown: e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); copy(); } },
  } : {};
  return (
    <AddressTooltip address={full}>
      <g className={`win ${b.kind}${on ? " on" : ""}${full ? " copyable" : ""}`} {...act}>
        <rect className="win-box" x={b.x} y={b.y} width={b.w} height={b.h} />
        <text className="win-name" x={b.x + m.padX} y={base}>{b.name}</text>
        {said ? <text className="win-said" x={b.x + m.padX} y={base + m.lh} aria-hidden="true">{said}</text>
          : b.role ? <text className="win-role" x={b.x + m.padX} y={base + m.lh}>{b.role}</text> : null}
        <text className="win-pct" x={b.x + b.w - m.padX} y={base + m.lh} textAnchor="end">{b.pct}</text>
        {b.bar > 0 ? <rect className="win-bar" x={b.x + 1} y={b.y + b.h - m.bar - 1} width={Math.max(2, (b.w - 2) * b.bar)} height={m.bar} /> : null}
      </g>
    </AddressTooltip>
  );
}

/** The holder map: wires under windows, the link being read drawn last so its whole wire shows. */
export function HolderMap({ map, selected, onSelect }) {
  const m = map.metrics;
  const book = useAddressBook();
  const onKey = (e, id) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(id); }
  };
  const pulled = map.wires.find(w => w.id === selected);
  const ends = new Set(pulled ? [pulled.from, pulled.to] : []);
  const wires = [...map.wires.filter(w => w.id !== selected), ...(pulled ? [pulled] : [])];
  const levels = LEVELS.filter(l => map.wires.some(w => w.level === l));
  return (
    <>
      <svg className="graph" viewBox={`${map.x} ${map.y} ${map.width} ${map.height}`} width={Math.ceil(map.width)} role="group" aria-label="Holder connection map">
        <defs>
          <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect className="hatch-ink" width="2" height="5" />
          </pattern>
          {/* One arrowhead per level (and the one being read): an SVG marker cannot take its line's color. */}
          {[...LEVELS, "on"].map(l => (
            <marker key={l} id={`arrow-${l}`} className={`arrow lvl-${l}`} viewBox="0 0 8 8" refX="8" refY="4" markerUnits="userSpaceOnUse"
              markerWidth="9" markerHeight="9" orient="auto-start-reverse">
              <path d="M0,0 L8,4 L0,8 z" />
            </marker>
          ))}
        </defs>
        {map.frame ? (
          <g className={map.frame.off ? "cluster off" : "cluster"} aria-hidden="true">
            <rect x={map.frame.x} y={map.frame.y} width={map.frame.w} height={map.frame.h} />
            {/* The name breaks the frame's edge: a patch of the background under it, not a halo, so no dash shows between its words. */}
            <rect className="cluster-back" x={map.frame.x + m.padX - 6} y={map.frame.y - m.size * 0.7} width={map.frame.label.length * m.cw + 12} height={m.size * 1.4} />
            <text x={map.frame.x + m.padX} y={map.frame.y + m.size * 0.35}>{map.frame.label}</text>
          </g>
        ) : null}
        {map.looseHead ? <text className="loose-head" x={map.looseHead.x} y={map.looseHead.y}>No link found</text> : null}
        {/* Each wide transparent .hit comes right before its visible .edge: the CSS uses `.hit:hover + .edge`. */}
        {wires.map(w => {
          const on = w.id === selected;
          const marker = `url(#arrow-${on ? "on" : w.level})`;
          const [x1, y1, x2, y2] = w.hit;
          const e = w.link;
          return (
            <Fragment key={w.id}>
              <line className="hit" data-link={w.id} tabIndex={0} role="button" aria-label={`Connection ${e.title}: ${e.type}, ${e.level}`}
                x1={x1} y1={y1} x2={x2} y2={y2} onClick={() => onSelect(w.id)} onKeyDown={ev => onKey(ev, w.id)} />
              <path className={`edge lvl-${w.level}${on ? " on" : ""}`} d={path(w.points)}
                markerStart={w.start ? marker : undefined} markerEnd={w.end ? marker : undefined} />
              {/* The reason, written on its branch: what ties the two, in a word or three. */}
              <text className={`edge-reason lvl-${w.level}${on ? " on" : ""}`} aria-hidden="true" x={w.label.x} y={w.label.y}
                textAnchor={w.label.anchor} onClick={() => onSelect(w.id)}>
                {w.label.lines.map((l, i) => <tspan key={i} x={w.label.x} dy={i ? m.lh : 0}>{l}</tspan>)}
              </text>
            </Fragment>
          );
        })}
        {map.boxes.map(b => <Window key={b.key} b={b} on={ends.has(b.key)} m={m} full={book[b.name] || null} />)}
      </svg>
      {levels.length ? <p className="map-key" aria-hidden="true">{levels.map(l => <St key={l} kind={l} />)}</p> : null}
    </>
  );
}

/** The link being read: what ties the pair, its level, its evidence as a dated log, and its caveat. */
function WhyPanel({ link, evidence, route }) {
  /* A link just picked: its answer comes into view, so the reader never scrolls to find it. Not the link
     the node opens with: then the map is what the reader came to see, and it stays in view. */
  const ref = useRef(null);
  const shown = useRef(link.id);
  useEffect(() => {
    if (shown.current === link.id) return;
    shown.current = link.id;
    ref.current?.scrollIntoView?.({ block: "nearest" });
  }, [link.id]);
  return (
    <section className="why panel" id="why" ref={ref} data-route={route || undefined} aria-label="Why this connection">
      <span className="label">Why this connection</span>
      <h4><T>{link.title}</T></h4>
      <div><St kind={link.level}>{`${link.level} · ${link.type}`}</St></div>
      <p className="reason"><T>{link.reason}</T></p>
      {link.ev.length ? (
        <ol className="log why-ev console-log">
          {link.ev.map(id => (
            <li key={id}>
              <time>{evidence[id] ? String(evidence[id].at).slice(5) : ""}</time>
              <span><Ev id={id} />{" "}<span className="dim">{evidence[id] ? <T>{evidence[id].text}</T> : "open it to read it"}</span></span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dim why-none">No transaction links this pair directly.</p>
      )}
      <p className="caveat"><T>{link.caveat}</T></p>
    </section>
  );
}

export function Holders({ d, ctx, app }) {
  const selected = ctx.link?.id;
  const map = useMemo(() => layoutHolderMap(d, SCREEN), [d]);
  return (
    <>
      <div className="mod-head"><Tag>{d.holders}</Tag></div>
      <span className="label">Supply by group</span>
      <div className="supply" aria-hidden="true">
        {d.supply.map(s => <i key={s.label} className={s.cls} style={{ width: `${s.pct}%` }} />)}
      </div>
      <div className="supply-key">
        {d.supply.map(s => <span key={s.label}><b>{`${s.pct}%`}</b> {s.label}</span>)}
      </div>
      {/* The map at its own size, never stretched: the list beside it when the column has room, under it when not. */}
      <div className="hold-grid">
        <div className="hold-main" style={{ "--map-w": `${Math.ceil(map.width) + 2 * 18 + 2}px` }}>
          <div className="panel" id="graph-wrap"><HolderMap map={map} selected={selected} onSelect={app.selectLink} /></div>
          {/* The answer to the link just picked sits under the map that asked it, not two screens down. */}
          {ctx.link ? <WhyPanel link={ctx.link} evidence={ctx.evidence || {}} route={ctx.linkRoute} /> : null}
        </div>
        <div className="hold-side">
          <div className="edge-list" id="edge-list" aria-label="Links">
            {d.links.map(link => <Connection key={link.id} link={link} selected={selected} onSelect={app.selectLink} />)}
          </div>
          <div className="panel"><span className="label">Groups</span><KV rows={d.groups} /></div>
        </div>
      </div>
      {d.links.length === 0 ? <p className="mod-sub" id="no-links">No links between these holders were found in what was read.</p> : null}
    </>
  );
}
