/* Holder connections: supply by group, the link graph and the "why this connection" panel. Each link
   shows its evidence level by line shape (solid, dashed, dotted, faint), not by color alone, and the
   evidence behind it is read through the API, never from the fixture. */
import { Fragment } from "react";
import { St, Ev, KV } from "../components/ui.jsx";

const radius = n => (n.pct ? 7 + Math.sqrt(n.pct) * 8 : 8);

/** The holder map (also drawn by the case in short, CaseSimple). */
export function Graph({ d, selected, onSelect }) {
  const onKey = (e, id) => {
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onSelect(id); }
  };
  return (
    <svg className="graph" viewBox="0 0 760 460" role="group" aria-label="Holder connection map">
      <defs>
        <pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="#000" /><rect width="2" height="6" fill="#9a9e9c" />
        </pattern>
      </defs>
      {/* each wide transparent .hit line comes right before its visible .edge: the CSS uses `.hit:hover + .edge` */}
      {d.links.map(e => {
        const p = d.nodes[e.from], q = d.nodes[e.to];
        if (!p || !q) return null;
        const cls = `edge lvl-${e.level} ${e.level === "weak" ? "" : "strong"} ${e.id === selected ? "on" : ""}`;
        return (
          <Fragment key={e.id}>
            <line className="hit" data-link={e.id} tabIndex={0} role="button" aria-label={`Connection ${e.title}: ${e.type}`}
              x1={p.x} y1={p.y} x2={q.x} y2={q.y} onClick={() => onSelect(e.id)} onKeyDown={ev => onKey(ev, e.id)} />
            <line className={cls} x1={p.x} y1={p.y} x2={q.x} y2={q.y} />
          </Fragment>
        );
      })}
      {Object.entries(d.nodes).map(([key, n]) => {
        const s = radius(n), hi = n.kind === "clu" || n.kind === "fund";
        return (
          <Fragment key={key}>
            <rect className={`node ${n.kind || ""}`} x={n.x - s / 2} y={n.y - s / 2} width={s} height={s} />
            <text className={hi ? "hi" : ""} x={n.x} y={n.y + s / 2 + 15} textAnchor="middle">{n.label}</text>
            {n.pct ? <text x={n.x} y={n.y + s / 2 + 29} textAnchor="middle">{`${n.pct}%`}</text> : null}
          </Fragment>
        );
      })}
    </svg>
  );
}

function WhyPanel({ link, evidence, route, showRoute }) {
  return (
    <div className="why panel" id="why" data-route={route || undefined}>
      <span className="label">Why this connection</span>
      <h4>{link.title}</h4>
      <div><St kind={link.level}>{`${link.level} · ${link.type}`}</St></div>
      <p className="reason">{link.reason}</p>
      {link.ev.length ? (
        <div className="list" style={{ gap: "6px" }}>
          {link.ev.map(id => (
            <div key={id}><Ev id={id} /> <span className="dim" style={{ fontSize: ".75rem" }}>{evidence[id] ? `${evidence[id].at} · ${evidence[id].text}` : "open it to read it"}</span></div>
          ))}
        </div>
      ) : (
        <div className="dim" style={{ fontSize: ".75rem" }}>no transaction links this pair directly</div>
      )}
      <p className="caveat">{link.caveat}</p>
      {route && showRoute ? <p className="dim" style={{ fontSize: ".7rem", marginTop: "10px" }}><code>{route}</code></p> : null}
    </div>
  );
}

export function Holders({ d, ctx, app }) {
  const selected = ctx.link?.id;
  return (
    <>
      <div className="mod-head"><h3>Holder connections</h3><St kind="clear">{d.holders}</St></div>
      <p className="mod-sub">Supply distribution and the documented links between holders. Select a line to see why two wallets are connected: solid is a fact, dashed an indication, dotted a hypothesis, faint dots a weak link. Square size follows share of supply.</p>
      <span className="label">Supply by group</span>
      <div className="supply" aria-hidden="true">
        {d.supply.map(s => <i key={s.label} className={s.cls} style={{ width: `${s.pct}%` }} />)}
      </div>
      <div className="supply-key">
        {d.supply.map(s => <span key={s.label}><b>{`${s.pct}%`}</b> {s.label}</span>)}
      </div>
      <div className="grid-g" style={{ marginTop: "26px" }}>
        <div className="panel" id="graph-wrap"><Graph d={d} selected={selected} onSelect={app.selectLink} /></div>
        <div>
          <div className="panel"><span className="label">Groups</span><KV rows={d.groups} /></div>
          <div className="edge-list" style={{ marginTop: "18px", display: "grid", gap: "2px" }} id="edge-list">
            {d.links.map(e => (
              <button key={e.id} type="button" data-link={e.id} aria-pressed={e.id === selected} onClick={() => app.selectLink(e.id)}>
                <span>{e.title}</span><St kind={e.level}>{e.level}</St>
              </button>
            ))}
          </div>
        </div>
      </div>
      {d.links.length === 0 ? <p className="mod-sub" id="no-links">No links between these holders were found in what was read.</p> : null}
      {ctx.link ? <WhyPanel link={ctx.link} evidence={ctx.evidence || {}} route={ctx.linkRoute} showRoute={app.demo} /> : null}
    </>
  );
}
