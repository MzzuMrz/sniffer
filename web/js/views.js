/* ======================================================================
   Views: each module renders from the payload GET /cases/{id}/modules/{m}
   returns (d). Watchlists and cases also take state served by their own
   endpoints (ctx). Anything a person typed goes through esc().
   ====================================================================== */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c]);
const evBtn = id => `<button type="button" class="ev" data-ev="${id}" aria-label="Open evidence ${id}">${id}</button>`;
const evs = ids => (ids && ids.length ? " " + ids.map(evBtn).join(" ") : "");
const st = (kind, text) => `<span class="st ${kind}">${text || kind}</span>`;
const kv = rows => `<dl class="kv">${rows.map(r => `<dt>${r.k}</dt><dd>${r.code ? `<code>${r.v}</code>` : r.addr ? `<span class="addr">${r.v}</span>` : r.v}${evs(r.ev)}${r.note ? `<small>${r.note}${evs(r.noteEv)}</small>` : ""}</dd>`).join("")}</dl>`;
const findingList = items => `<ul class="list">${items.map(f => `<li>${st(f.level)}<span>${f.text}${evs(f.ev)}</span></li>`).join("")}</ul>`;
const gapList = items => `<ul class="list">${items.map(g => `<li>${st("unverified", g.tag)}<span>${g.text}${evs(g.ev)}</span></li>`).join("")}</ul>`;

const VIEWS = {};

VIEWS.overview = d => `
  <div class="mod-head"><h3>${d.name} <span class="muted">${d.symbol}</span></h3>${d.chips.map(c => st("clear", c)).join(" ")}</div>
  <p class="mod-sub">Token overview. ${d.intro}</p>
  <div class="grid2">
    <div class="panel"><span class="label">Token</span>${kv(d.token)}</div>
    <div class="panel">
      <span class="label">Findings so far</span>${findingList(d.findings)}
      <hr class="dots" style="margin:20px 0 16px">
      <span class="label">Pending</span>${gapList(d.gaps)}
    </div>
  </div>`;

/* ---- holders: the graph and the "why this connection" panel ---------------------------------- */
function graphSVG(d, selected) {
  const r = n => (n.pct ? 7 + Math.sqrt(n.pct) * 8 : 8);
  const edges = d.links.map(e => {
    const p = d.nodes[e.from], q = d.nodes[e.to];
    const cls = `edge ${e.level === "weak" ? "" : "strong"} ${e.id === selected ? "on" : ""}`;
    return `<line class="hit" data-link="${e.id}" tabindex="0" role="button" aria-label="Connection ${e.title}: ${e.type}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>` +
      `<line class="${cls}" x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`;
  }).join("");
  const nodes = Object.values(d.nodes).map(n => {
    const s = r(n), hi = n.kind === "clu" || n.kind === "fund";
    return `<rect class="node ${n.kind || ""}" x="${n.x - s / 2}" y="${n.y - s / 2}" width="${s}" height="${s}"/>` +
      `<text class="${hi ? "hi" : ""}" x="${n.x}" y="${n.y + s / 2 + 15}" text-anchor="middle">${n.label}</text>` +
      (n.pct ? `<text x="${n.x}" y="${n.y + s / 2 + 29}" text-anchor="middle">${n.pct}%</text>` : "");
  }).join("");
  return `<svg class="graph" viewBox="0 0 760 460" role="group" aria-label="Holder connection map">
    <defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill="#000"/><rect width="2" height="6" fill="#9a9e9c"/></pattern></defs>${edges}${nodes}</svg>`;
}

function whyPanel(link, route) {
  return `<div class="why panel" id="why">
    <span class="label">Why this connection</span>
    <h4>${link.title}</h4>
    <div>${st(link.level, link.type)}</div>
    <p class="reason">${link.reason}</p>
    ${link.ev.length ? `<div class="list" style="gap:6px">${link.ev.map(id => `<div>${evBtn(id)} <span class="dim" style="font-size:.75rem">${EVIDENCE[id].at} · ${EVIDENCE[id].text}</span></div>`).join("")}</div>`
      : `<div class="dim" style="font-size:.75rem">no transaction links this pair directly</div>`}
    <p class="caveat">${link.caveat}</p>
    ${route ? `<p class="dim" style="font-size:.7rem;margin-top:10px"><code>${route}</code></p>` : ""}
  </div>`;
}

VIEWS.holders = (d, ctx) => `
  <div class="mod-head"><h3>Holder connections</h3>${st("clear", d.holders)}</div>
  <p class="mod-sub">Supply distribution and the documented links between holders. Select a dotted line to see why two wallets are connected. Square size follows share of supply.</p>
  <span class="label">Supply by group</span>
  <div class="supply" aria-hidden="true">${d.supply.map(s => `<i class="${s.cls}" style="width:${s.pct}%"></i>`).join("")}</div>
  <div class="supply-key">${d.supply.map(s => `<span><b>${s.pct}%</b> ${s.label}</span>`).join("")}</div>
  <div class="grid-g" style="margin-top:26px">
    <div class="panel" id="graph-wrap">${graphSVG(d, ctx.link.id)}</div>
    <div>
      <div class="panel"><span class="label">Groups</span>${kv(d.groups)}</div>
      <div class="edge-list" style="margin-top:18px;display:grid;gap:2px" id="edge-list">
        ${d.links.map(e => `<button type="button" data-link="${e.id}" aria-pressed="${e.id === ctx.link.id}"><span>${e.title}</span>${st(e.level, e.level === "weak" ? "weak" : "documented")}</button>`).join("")}
      </div>
    </div>
  </div>
  ${whyPanel(ctx.link, ctx.linkRoute)}`;

VIEWS.security = d => `
  <div class="mod-head"><h3>Token security</h3></div>
  <p class="mod-sub">Properties and permissions of the mint, with the result, what it means and where it was read from.</p>
  <div class="legend"><span>${st("detected")} issue found</span><span>${st("context")} needs context</span><span>${st("clear")} checked, no issue</span><span>${st("unverified")} could not check</span></div>
  <div class="checks">${d.checks.map(c => `
    <div class="check"><div>${st(c.state)}</div><div><h4>${c.name} <span class="res">· ${c.result}</span></h4><p class="exp">${c.text}</p><p class="src">source: ${c.source}${evs(c.ev)}</p></div></div>`).join("")}
  </div>`;

VIEWS.deployer = d => `
  <div class="mod-head"><h3>Deployer <span class="muted addr">${d.address}</span></h3></div>
  <p class="mod-sub">The address that signed GRAIN's creation. Launch count and activity are shown as facts; any indicator lists its criterion.</p>
  <div class="grid2">
    <div class="panel"><span class="label">Profile</span>${kv(d.profile)}</div>
    <div class="panel">
      <span class="label">Pattern across launches</span>
      <p style="font-size:var(--step--1)">${d.pattern.text}</p>
      <p class="muted" style="font-size:var(--step--1);margin-top:10px">${d.pattern.criterion}</p>
      <div style="margin-top:14px">${st(d.pattern.level)}</div>
    </div>
  </div>
  <div class="panel" style="margin-top:22px">
    <span class="label">Tokens created by this address</span>
    <div class="table-scroll"><table class="term">
      <thead><tr><th>Token</th><th>Created</th><th>Peak mcap</th><th>Now</th><th>Dev allocation</th><th>Promoted by</th></tr></thead>
      <tbody>${d.launches.map(l => `<tr><td class="k">${l.current ? `<b>${l.token}</b>` : l.token}</td><td class="k">${l.created}</td><td>${l.peak}</td><td>${l.now}</td><td>${l.dev}</td><td class="k${l.by ? "" : " muted"}">${l.by || "no linked account"}</td></tr>`).join("")}</tbody>
    </table></div>
    <p class="src dim" style="font-size:.75rem;margin-top:10px">${d.attribution}</p>
  </div>
  <div class="panel" style="margin-top:22px"><span class="label">Documented connections</span>${findingList(d.connections)}</div>`;

VIEWS.funding = d => {
  const tagCls = t => (t === "swap" ? "swap" : t === "liquidity" ? "liq" : t === "end" ? "end" : "");
  const side = (a, note) => `${a}${note ? ` <span class="dim">(${note})</span>` : ""}`;
  const hop = h => `
    <div class="hop ${h.tags.includes("end") ? "end" : ""}">
      <span class="when">${h.when}</span>
      <span class="path">${side(h.from, h.fromNote)} <span class="arrow">-></span> ${side(h.to, h.toNote)}</span>
      <span class="amt">${h.amount}</span>
      <span class="meta">${h.tags.map(t => `<span class="tag ${tagCls(t)}">${t === "end" ? "visibility ends" : t}</span>`).join("")}${evs(h.ev)}${h.note ? `<span>${h.note}</span>` : ""}</span>
    </div>`;
  return `
  <div class="mod-head"><h3>Funding trace</h3></div>
  <p class="mod-sub">The money behind the launch, from its first labeled source to where it leaves view. Transfers, swaps and liquidity moves are tagged separately.</p>
  <div class="legend"><span><span class="tag">transfer</span> SOL or token moved</span><span><span class="tag swap">swap</span> traded on a pool</span><span><span class="tag liq">liquidity</span> added or removed</span><span><span class="tag end">visibility ends</span> trace stops</span></div>
  <div class="trace">${d.groups.map(g => `<div class="trace-group label">${g.label}</div>${g.hops.map(hop).join("")}`).join("")}</div>`;
};

VIEWS.social = d => `
  <div class="mod-head"><h3>Social history</h3>${st("clear", d.account_id)}</div>
  <p class="mod-sub">Public accounts tied to the token by evidence, with what they changed and said. History covers only what was captured.</p>
  <div class="grid2">
    <div class="panel"><span class="label">Account</span>${kv(d.account)}</div>
    <div class="panel">
      <span class="label">Username history</span>
      <ul class="list">${d.handles.map(h => `<li><span class="dim">${h.date}</span><span>${h.text}${h.chip ? " " + st("context", h.chip) : ""}</span></li>`).join("")}</ul>
      <p class="muted" style="font-size:.75rem;margin-top:14px">Dates are the first capture showing each change. The real change may have happened earlier.</p>
    </div>
  </div>
  <div class="panel" style="margin-top:22px">
    <span class="label">Posts against onchain events</span>
    <div class="tl">
      <div class="tl-row tl-head"><span>UTC</span><span>Onchain</span><span>Account</span></div>
      ${d.timeline.map(r => `<div class="tl-row"><span class="d">${r.when}</span><span class="on">${r.onchain ? r.onchain + evs(r.onEv) : ""}</span><span class="so${r.gone ? " gone" : ""}">${r.account || ""}${r.account && !r.accNote ? evs(r.accEv) : ""}${r.accNote ? `<br><span class="dim" style="font-size:.75rem;text-decoration:none">${r.accNote}${evs(r.accEv)}</span>` : ""}</span></div>`).join("")}
    </div>
  </div>
  <p class="note">${d.note}</p>`;

VIEWS.summary = d => `
  <div class="mod-head"><h3>Research summary</h3></div>
  <p class="mod-sub">What the modules add up to, sorted by how well each point is supported. No score and no recommendation.</p>
  <div class="sum-cols">${d.blocks.map(b => `<div class="panel"><span class="label">${st(b.level)} ${b.title}</span>${b.items.map(i => `<div class="sum-item">${i.text}${evs(i.ev)}${i.why ? `<p class="why2">${i.why}</p>` : ""}</div>`).join("")}</div>`).join("")}</div>
  <div class="panel" style="margin-top:22px"><span class="label">Still to check</span>${gapList(d.gaps)}</div>
  <p class="note">${d.note}</p>`;

VIEWS.watchlists = (d, ctx) => {
  const unseen = ctx.alerts.filter(a => !a.seen).length;
  return `
  <div class="mod-head"><h3>Watchlists &amp; alerts</h3>${unseen ? st("detected", `${unseen} new`) : st("clear", "all seen")}</div>
  <p class="mod-sub">Tokens, wallets and accounts saved from this case, with the changes that trigger an alert.</p>
  <div class="grid2">
    <div class="panel">
      <span class="label">Watching</span>
      <div class="table-scroll"><table class="term">
        <thead><tr><th>Item</th><th>Alert when</th><th></th></tr></thead>
        <tbody>${ctx.watches.map(w => `<tr><td class="k">${esc(w.target)}</td><td>${esc(w.rule)}</td><td class="k"><button class="btn ghost small" type="button" data-unwatch="${esc(w.id)}" aria-label="Stop watching ${esc(w.target)}">Remove</button></td></tr>`).join("") || `<tr><td colspan="3" class="dim">Nothing watched yet.</td></tr>`}</tbody>
      </table></div>
      <form class="row-form" id="watch-form" style="margin-top:16px" autocomplete="off">
        <select class="field" id="watch-kind" aria-label="What to watch">${Object.keys(WATCH_RULES).map(k => `<option value="${k}"${k === ctx.kind ? " selected" : ""}>${k}</option>`).join("")}</select>
        <input class="field" id="watch-target" placeholder="$TICKER, address or @account" aria-label="Target" value="${esc(ctx.draftTarget || "")}">
        <select class="field" id="watch-rule" aria-label="Alert rule">${WATCH_RULES[ctx.kind].map(r => `<option>${r}</option>`).join("")}</select>
        <button class="btn small" type="submit">Add watch</button>
      </form>
      ${ctx.error ? `<p class="ca-error" role="alert">${esc(ctx.error)}</p>` : ""}
    </div>
    <div class="panel">
      <div class="toolbar" style="margin-bottom:12px"><span class="label grow" style="margin:0">Recent alerts</span>${unseen ? `<button class="btn ghost small" type="button" id="alerts-seen">Mark all seen</button>` : ""}</div>
      <ul class="list">${ctx.alerts.map(a => `<li class="${a.seen ? "seen" : ""}"><span class="dim">${a.at}</span><span>${a.seen ? "" : st("detected", "new") + " "}${a.text}${evs(a.ev)}</span></li>`).join("")}</ul>
    </div>
  </div>`;
};

VIEWS.cases = (d, ctx) => {
  if (ctx.share) return shareView(ctx.share);
  const snap = ctx.snapshots.find(s => s.id === ctx.compare) || ctx.snapshots[0];
  return `
  <div class="mod-head"><h3>Saved investigations</h3></div>
  <p class="mod-sub">Each case keeps its notes, its evidence and the date every figure was read, so historical and current data never mix.</p>
  <div class="toolbar"><span class="grow">Case 0142 is open.</span>
    <button class="btn ghost small" type="button" id="snap-btn">Take snapshot</button>
    <button class="btn small" type="button" id="share-btn">Preview shared view</button></div>
  <div class="table-scroll"><table class="term">
    <thead><tr><th>Case</th><th>Subject</th><th>Opened</th><th>Last consulted</th><th>Evidence</th><th>Status</th></tr></thead>
    <tbody>${d.cases.map(c => `<tr><td class="k">${c.current ? `<b>${c.id}</b>` : c.id}</td><td class="k">${c.subject}</td><td class="k">${c.opened}</td><td class="k">${c.last}</td><td>${c.current ? `${c.evidence} · ${ctx.notes.length} notes` : c.evidence}</td><td>${st(c.status === "open" ? "context" : "clear", c.status)}</td></tr>`).join("")}</tbody>
  </table></div>
  <div class="grid2" style="margin-top:22px">
    <div class="panel">
      <span class="label">Case 0142 · snapshot vs live</span>
      <div class="row-form" style="margin-bottom:12px"><select class="field" id="snap-pick" aria-label="Snapshot to compare">${ctx.snapshots.map(s => `<option value="${esc(s.id)}"${s === snap ? " selected" : ""}>${s.at} · ${esc(s.by)}</option>`).join("")}</select></div>
      <div class="table-scroll"><table class="term">
        <thead><tr><th>Field</th><th>${snap.at} (snapshot)</th><th>Live</th></tr></thead>
        <tbody>${Object.keys(d.live).map(k => `<tr><td class="k">${k}</td><td>${snap.values[k]}</td><td>${d.live[k] === snap.values[k] ? d.live[k] : `<b>${d.live[k]}</b>`}</td></tr>`).join("")}</tbody>
      </table></div>
      <p class="dim" style="font-size:.75rem;margin-top:8px">Values that changed since the snapshot are in bold.</p>
    </div>
    <div class="panel">
      <span class="label">Notes · private</span>
      <ul class="list">${ctx.notes.map(n => `<li><span class="dim">${n.at.slice(5, 10)}</span><span>${esc(n.text)}${evs(n.ev)}</span></li>`).join("")}</ul>
      <form id="note-form" style="display:grid;gap:8px;margin-top:16px" autocomplete="off">
        <label for="note-text" class="dim" style="font-size:.75rem">New note, only you see it</label>
        <textarea class="field" id="note-text" maxlength="1000" placeholder="What did you just find?">${esc(ctx.draftNote || "")}</textarea>
        <button class="btn small" type="submit" style="justify-self:start">Save note</button>
      </form>
      ${ctx.error ? `<p class="ca-error" role="alert">${esc(ctx.error)}</p>` : ""}
    </div>
  </div>`;
};

function shareView(s) {
  return `
  <div class="share-banner"><span>This is what people with the link see: findings, gaps, sources and read dates. Your notes stay out.</span>
    <button class="btn ghost small" type="button" id="share-close">Back to the case</button></div>
  <div class="mod-head"><h3>Case ${s.case_id} · findings</h3>${st("clear", "shared view")}</div>
  <div class="copy-row" style="margin:6px 0 22px"><code id="share-link">${s.link}</code><button class="btn ghost" type="button" id="copy-btn">Copy</button></div>
  <div class="sum-cols">${s.blocks.map(b => `<div class="panel"><span class="label">${st(b.level)} ${b.title}</span>${b.items.map(i => `<div class="sum-item">${i.text}${evs(i.ev)}</div>`).join("")}</div>`).join("")}</div>
  <div class="panel" style="margin-top:22px"><span class="label">Still to check</span>${gapList(s.gaps)}</div>
  <p class="note">Sources: ${s.sources.join(" · ")}. Every figure carries the date it was read.</p>`;
}

/* A module that is still building: its name, its status and a dotted skeleton. */
function buildingView(mod, status) {
  const what = status === "queued" ? "is waiting for a worker" : status === "failed" ? "could not be read on this attempt" : "is reading its sources";
  return `
  <div class="mod-head"><h3>${mod.name}</h3>${st("unverified", status)}</div>
  <p class="mod-sub">This module ${what}. The other modules keep loading, and this one opens on its own when it is ready.</p>
  <div class="skel" aria-hidden="true"><i style="width:72%"></i><i style="width:54%"></i><i style="width:80%"></i><i style="width:38%"></i><i style="width:66%"></i></div>`;
}

function readAtFooter(meta, status) {
  const when = meta.read_at.slice(0, 16).replace("T", " ") + " UTC";
  return `<div class="read-at"><span>read ${when}</span>${meta.sources.length ? `<span>sources: ${meta.sources.join(", ")}</span>` : ""}<span>status: ${status}</span><code>${meta.route}</code></div>`;
}

function partialBanner(d) {
  const gaps = (d.gaps || []).filter(g => g.tag === "partial");
  return `<div class="partial">${st("unverified", "partial")}<span>Part of this module could not be read. What is shown is complete as far as it goes; the missing part is listed.</span>${gapList(gaps)}</div>`;
}
