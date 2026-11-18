/* 03. holders: who holds the supply, and which wallets are tied, drawn as a hypertext map. Each holder
   is a window with its title bar; each link is an arrow that carries its reason written on it ("shared
   funding source", "timing only") and its evidence level in the thread's grammar: the line's shape
   (solid, dashed, dotted, faint) and its color (white a fact, amber not proven yet, dim a weak link).
   The link being read is the thread pulled: cyan. Its evidence is read through the API, never from the
   fixture, and listed under "why this connection" as a dated log. */
import { Fragment, useEffect, useRef } from "react";
import { St, Ev, KV, Tag } from "../components/ui.jsx";

const side = n => (n.pct ? 7 + Math.sqrt(n.pct) * 8 : 8);
/* The map's text is 11px mono: about 6.6px a character. */
const CHAR = 7.8;
const TITLE = 14;

/** A link's line, cut short of both windows so its arrowhead lands on the target's edge. */
function ends(p, q) {
  const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
  const a = (side(p) / 2 + 4) / len, b = (side(q) / 2 + 7) / len;
  return { x1: p.x + dx * a, y1: p.y + dy * a, x2: q.x - dx * b, y2: q.y - dy * b };
}

/** A holder as a window: a title bar with its label over a body sized by its share of supply. */
function Window({ n }) {
  const s = side(n);
  const w = Math.max(s, n.label.length * CHAR + 10);
  const top = n.y - s / 2 - TITLE - 2;
  const hi = n.kind === "clu" || n.kind === "fund";
  return (
    <g className={`win ${n.kind || ""}`}>
      <rect className="win-bar" x={n.x - w / 2} y={top} width={w} height={TITLE} />
      <text className={hi ? "win-label hi" : "win-label"} x={n.x} y={top + 10.5} textAnchor="middle">{n.label}</text>
      <rect className={`node ${n.kind || ""}`} x={n.x - s / 2} y={n.y - s / 2} width={s} height={s} />
      {n.pct ? <text className="win-pct" x={n.x} y={n.y + s / 2 + 13} textAnchor="middle">{`${n.pct}%`}</text> : null}
    </g>
  );
}

const LEVELS = ["fact", "indication", "hypothesis", "weak", "on"];

/** The map's frame: the windows' own bounds and a margin, so the map fills its panel at a readable size. */
function frame(nodes) {
  const all = Object.values(nodes);
  if (!all.length) return "0 0 760 460";
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const n of all) {
    const s = side(n), w = Math.max(s, n.label.length * CHAR + 10) / 2;
    x0 = Math.min(x0, n.x - w); x1 = Math.max(x1, n.x + w);
    y0 = Math.min(y0, n.y - s / 2 - TITLE - 2); y1 = Math.max(y1, n.y + s / 2 + 16);
  }
  const m = 16;
  return `${Math.floor(x0 - m)} ${Math.floor(y0 - m)} ${Math.ceil(x1 - x0 + 2 * m)} ${Math.ceil(y1 - y0 + 2 * m)}`;
}

/** The holder map. Links first, windows over them: a link runs under a window, like a wire. */
export function Graph({ d, selected, onSelect }) {
  const onKey = (e, id) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(id); }
  };
  return (
    <svg className="graph" viewBox={frame(d.nodes)} role="group" aria-label="Holder connection map">
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#000" /><rect width="2" height="6" fill="#9a9e9c" />
        </pattern>
        {/* One arrowhead per level (and the one being read): an SVG marker cannot take its line's color. */}
        {LEVELS.map(l => (
          <marker key={l} id={`arrow-${l}`} className={`arrow lvl-${l}`} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L8,4 L0,8 z" />
          </marker>
        ))}
      </defs>
      {/* Each wide transparent .hit line comes right before its visible .edge: the CSS uses `.hit:hover + .edge`. */}
      {d.links.map(e => {
        const p = d.nodes[e.from], q = d.nodes[e.to];
        if (!p || !q) return null;
        const on = e.id === selected;
        const line = ends(p, q);
        const both = /<->/.test(e.title);
        const marker = `url(#arrow-${on ? "on" : e.level})`;
        return (
          <Fragment key={e.id}>
            <line className="hit" data-link={e.id} tabIndex={0} role="button" aria-label={`Connection ${e.title}: ${e.type}, ${e.level}`}
              {...line} onClick={() => onSelect(e.id)} onKeyDown={ev => onKey(ev, e.id)} />
            <line className={`edge lvl-${e.level}${on ? " on" : ""}`} {...line} markerEnd={marker} markerStart={both ? marker : undefined} />
          </Fragment>
        );
      })}
      {/* The reason, written on its link: what ties the two, in a word or three. */}
      {d.links.map(e => {
        const p = d.nodes[e.from], q = d.nodes[e.to];
        if (!p || !q) return null;
        /* Written beside its line, not on it: offset along the line's normal, on the side away from the map's center. */
        const dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy) || 1;
        let nx = -dy / len, ny = dx / len;
        const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2;
        if (nx * (mx - 380) + ny * (my - 230) < 0) { nx = -nx; ny = -ny; }
        return (
          <text key={`r-${e.id}`} className={`edge-reason lvl-${e.level}${e.id === selected ? " on" : ""}`} aria-hidden="true"
            x={mx + nx * 12} y={my + ny * 12 + 4} textAnchor="middle" onClick={() => onSelect(e.id)}>{e.type.toLowerCase()}</text>
        );
      })}
      {Object.entries(d.nodes).map(([key, n]) => <Window key={key} n={n} />)}
    </svg>
  );
}

/** The link being read: what ties the pair, its level, its evidence as a dated log, and its caveat. */
function WhyPanel({ link, evidence, route }) {
  /* A link just picked: its answer comes into view, so the reader never scrolls to find it. */
  const ref = useRef(null);
  useEffect(() => { ref.current?.scrollIntoView?.({ block: "nearest" }); }, [link.id]);
  return (
    <section className="why panel" id="why" ref={ref} data-route={route || undefined} aria-label="Why this connection">
      <span className="label">Why this connection</span>
      <h4>{link.title}</h4>
      <div><St kind={link.level}>{`${link.level} · ${link.type}`}</St></div>
      <p className="reason">{link.reason}</p>
      {link.ev.length ? (
        <ol className="log why-ev console-log">
          {link.ev.map(id => (
            <li key={id}>
              <time>{evidence[id] ? String(evidence[id].at).slice(5) : ""}</time>
              <span><Ev id={id} />{" "}<span className="dim">{evidence[id] ? evidence[id].text : "open it to read it"}</span></span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="dim why-none">No transaction links this pair directly.</p>
      )}
      <p className="caveat">{link.caveat}</p>
    </section>
  );
}

export function Holders({ d, ctx, app }) {
  const selected = ctx.link?.id;
  return (
    <>
      <div className="mod-head"><Tag>{d.holders}</Tag></div>
      <p className="mod-sub">Pick a link, on the map or in the list, to read why it exists: its line is its evidence level, a window's size its share of supply.</p>
      <span className="label">Supply by group</span>
      <div className="supply" aria-hidden="true">
        {d.supply.map(s => <i key={s.label} className={s.cls} style={{ width: `${s.pct}%` }} />)}
      </div>
      <div className="supply-key">
        {d.supply.map(s => <span key={s.label}><b>{`${s.pct}%`}</b> {s.label}</span>)}
      </div>
      <div className="grid-g">
        <div className="grid-main">
          <div className="panel" id="graph-wrap"><Graph d={d} selected={selected} onSelect={app.selectLink} /></div>
          {/* The answer to the link just picked sits under the map that asked it, not two screens down. */}
          {ctx.link ? <WhyPanel link={ctx.link} evidence={ctx.evidence || {}} route={ctx.linkRoute} /> : null}
        </div>
        <div className="grid-side">
          <div className="edge-list" id="edge-list" aria-label="Links">
            {d.links.map(e => (
              <button key={e.id} type="button" data-link={e.id} aria-pressed={e.id === selected} onClick={() => app.selectLink(e.id)}>
                <span>{e.title}</span><St kind={e.level}>{e.level}</St>
              </button>
            ))}
          </div>
          <div className="panel"><span className="label">Groups</span><KV rows={d.groups} /></div>
        </div>
      </div>
      {d.links.length === 0 ? <p className="mod-sub" id="no-links">No links between these holders were found in what was read.</p> : null}
    </>
  );
}
