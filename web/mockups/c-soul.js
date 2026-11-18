/* Propuesta «C con alma»: arma sobre el snapshot estático lo que cada movimiento necesita y deja
   prenderlos y apagarlos con el teclado. 1–8 un movimiento, 0 hoy (todo apagado), 9 todo, m el panel.
   El estado queda en la URL (?m=1234567) para poder compartir o comparar una combinación. */
(() => {
  const PAGE = document.body.dataset.mock;
  const MOVES = [
    { k: "1", name: "fósforo", ref: "board p.1 · Global System", what: "el negro con profundidad y el texto que se lee en blanco fósforo, con bloom real" },
    { k: "2", name: "lente", ref: "kry.pt", what: "la pantalla entra desde el desenfoque (1,4 s), la columna se funde al pie en vez de cortarse, la caída de la lente en el borde" },
    { k: "3", name: "retícula", ref: "kry.pt + 3Kingdoms", what: "el banner de la respuesta en una mira con grilla de puntos y etiquetas [ ] con datos del caso", only: "case" },
    { k: "4", name: "el hilo", ref: "board p.1 Storyspace + p.2", what: "el hilo tirado, dibujado: de la línea que cita a la caja de la prueba, con su nivel escrito", only: "case" },
    { k: "5", name: "lámina", ref: "board p.2 · Detroit", what: "índice en placas con número grande y minimedidor; marcas de corte y reglas en el tubo" },
    { k: "6", name: "etiqueta", ref: "board p.2 · Detroit", what: "el caso rotulado como bolsa de evidencia: código de barras del número de caso y la mint", only: "case" },
    { k: "7", name: "ledger", ref: "dir.emptiness", what: "el ledger del caso como campo de texto en las zonas muertas, y el rótulo vertical en el canto", only: "case" },
    { k: "8", name: "escena", ref: "board p.3 · 3Kingdoms", what: "el gate como el login de un MUD a lo ancho: arte, etiquetas, horizonte, regla, sistema, un prompt", only: "gate" },
  ].filter(Boolean);
  const applies = m => !m.only || m.only === PAGE;

  /* The case's own ledger (web/js/data.js, E-01…E-16): the texture is the evidence. */
  const LEDGER = [
    ["e-01", "2026-03-10 22:15", "exchange hot wallet 7 -> 8eZ1…44dQ 120.00 SOL", "2pXa…kW7c"],
    ["e-02", "2026-03-11 08:02", "8eZ1…44dQ -> 5Lf1…a9F3 119.90 SOL", "5mHr…u2Qe"],
    ["e-03", "2026-03-12 16:47", "5Lf1…a9F3 -> D3a9…7e2c 24.00 SOL", "3vBn…r8Ka"],
    ["e-04", "2026-03-12 17:05", "pump.fun create, creator D3a9…7e2c", "4kTq…9hZa"],
    ["e-05", "2026-03-12 17:06", "5Lf1…a9F3 -> 9cTe…4b7W 18.00 SOL", "6sLd…p3Vn"],
    ["e-06", "2026-03-12 17:07", "5Lf1…a9F3 -> 3a7F…91c2 16.00 SOL", "2wQe…h5Mt"],
    ["e-07", "2026-03-12 17:09", "5Lf1…a9F3 -> E41x…Zb3d 22.00 SOL", "7nRf…c1Yb"],
    ["e-08", "2026-03-12 17:07", "three bonding-curve buys, 18.4% of supply", "3 tx"],
    ["e-09", "2026-03-13 21:40", "migration to PumpSwap, LP burned", "9cKs…e4Wu"],
    ["e-10", "2026-03-13 21:55", "D3a9…7e2c sells 2.0% for 38.40 SOL", "8uJp…z6Dx"],
    ["e-11", "2026-03-13 23:12", "3a7F…91c2 -> Hq7m…c2Pv 2.1% GRAIN", "4hYc…m9Lr"],
    ["e-12", "2026-03-14 09:41", "5Lf1…a9F3 -> 9cTe…4b7W 12.50 SOL", "7be2…d4c0"],
    ["e-13", "2026-03-14 10:20", "D3a9…7e2c -> 5Lf1…a9F3 1.1% GRAIN", "3qNw…b8Hs"],
    ["e-14", "2026-03-22 14:03", "9cTe…4b7W adds GRAIN/SOL liquidity", "6dPz…v2Ck"],
    ["e-15", "2026-04-02 18:20", "9cTe…4b7W -> bridge deposit 91.00 SOL", "5rTb…n7Ga"],
    ["e-16", "2026-10-18 22:03", "3a7F…91c2 -> Pz8w…1kLs 1.2% GRAIN", "2kVm…q4Rd"],
  ];
  const ledgerHTML = () => {
    const one = LEDGER.map(([id, at, what, sig]) => `<b>${id}</b> ${at} ${what} sig ${sig} /// `).join("");
    return one.repeat(8);
  };

  const el = (tag, cls, html) => { const n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; };
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  /* ---------- state ---------- */
  const qs = new URLSearchParams(location.search);
  /* Opens on what the user approved on 2026-11-18 (3, 4, 5 and 8); the rest stay one key away, for the record. */
  const APPROVED = "3458";
  let on = new Set((qs.get("m") ?? APPROVED.split("").filter(k => applies(MOVES.find(m => m.k === k))).join("")).split("").filter(k => MOVES.some(m => m.k === k)));
  const root = () => $(".stage.tube") || $(".gate-page");

  /* ---------- builders ---------- */
  function buildCommon() {
    const r = root();
    document.body.append(el("div", "lens"));
    const crop = el("div", "crop");
    crop.innerHTML = `<i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i>` +
      [25, 50, 75].map(p => `<i class="tk t" style="left:${p}%"></i><i class="tk b" style="left:${p}%"></i>`).join("") +
      `<i class="sq" style="left:calc(50% - 22px)"></i><i class="sq" style="left:calc(50% - 14px)"></i>`;
    r.append(crop);
    const meta = $("#case-meta")?.textContent || "";
    const no = (meta.match(/CASE\s+(\d+)/i) || [, "0142"])[1];
    r.append(el("div", "vlabel", PAGE === "case"
      ? `CASE_${no} OPEN; READ 2026-10-19 14:22 UTC; SOLANA_MAINNET;`
      : `THREADLINE; READ-ONLY; PUBLIC DATA; NO ADVICE;`));
  }

  function buildCase() {
    const meta = $("#case-meta")?.textContent || "";
    const no = (meta.match(/CASE\s+(\d+)/i) || [, "0142"])[1];

    /* 3 · the reticle around the answer's banner */
    const banner = $(".module pre.banner");
    if (banner) {
      const wrap = el("div", "reticle");
      banner.before(wrap); wrap.append(banner);
      ["tl", "tr", "bl", "br"].forEach(c => wrap.append(el("i", "rc " + c)));
      const toCheck = $$('.sig-group[data-kind="off"] .sigs > li, .sig-group[data-kind="ctx"] .sigs > li').length;
      const src = ($("#module-meta")?.textContent || "").replace(/^\s*sources\s*/i, "").replace(/\.$/, "").toLowerCase();
      wrap.append(el("span", "tag t-tl", `[case-<b>${no}</b>]`));
      wrap.append(el("span", "tag t-tr", `[<b>the answer</b>]`));
      wrap.append(el("span", "tag t-bl", `[${src || "derived from 02.–07."}]`));
      wrap.append(el("span", "tag t-br", `[<b>${toCheck}</b> to check]`));
    }

    /* 4 · the thread, drawn */
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "thread-svg");
    root().append(svg);

    /* 5 · meters: what each node adds to the answer (mockup values; the real build counts the summary's
       findings that cite each node) */
    const N = { summary: 5, overview: 3, holders: 4, security: 2, deployer: 2, funding: 2, social: 1 };
    $$(".index-list a").forEach(a => {
      const id = (a.id || "").replace("node-", "");
      if (!(id in N)) return;
      const g = a.querySelector(".glyph");
      const m = el("span", "meter");
      m.dataset.status = g?.dataset.status || "ready";
      m.title = `${N[id]} of 5`;
      m.innerHTML = Array.from({ length: 5 }, (_, i) => `<i class="${i < N[id] ? "on" : ""}"></i>`).join("");
      a.append(m);
    });

    /* 6 · the evidence-bag label: Code 39 of the case number, then the mint */
    const row = $(".id-row"), mint = $("#app-ca");
    if (row && mint) {
      const lab = el("div", "evlabel");
      lab.append(barcode(`TL-${no}`));
      const code = el("span", "code", `TL-${no} · CASE FILE`);
      lab.append(code);
      lab.append(mint.cloneNode(true));
      row.append(lab);
    }

    /* 7 · ledger fields in the dead zones */
    root().append(el("div", "ledger l-side", ledgerHTML()));
    root().append(el("div", "ledger l-room", ledgerHTML()));

    $(".col .module")?.addEventListener("scroll", () => requestAnimationFrame(layout), { passive: true });
  }

  function buildGate() {
    const page = $(".gate-page"), gate = $(".gate");
    /* 7 · ledger at both sides of the first screen */
    page.append(el("div", "ledger l-gl", ledgerHTML()));
    page.append(el("div", "ledger l-gr", ledgerHTML()));

    /* 8 · the scene */
    const scene = el("div", "scene");
    scene.innerHTML = `
      <p class="enter-line">&lt;Entering Threadline.  <b>Paste a contract</b>, or press <b>e</b> to open the example case&gt;</p>
      <div class="scene-art">
        <pre class="stars" aria-hidden="true"></pre>
        <span class="tg" style="left:0;top:4px">THREADLINE</span>
        <span class="tg" style="left:39%;top:30px">solana</span>
        <span class="tg" style="left:58%;top:84px">pump.fun</span>
        <span class="tg" style="left:37%;top:212px">evidence</span>
        <span class="tg" style="left:0;top:300px">read-only</span>
        <span class="tg" style="right:0;top:22px">no advice</span>
        <p class="say">paste a contract. I'll pull the threads.</p>
      </div>
      <pre class="ground" aria-hidden="true"></pre>
      <p class="rule" aria-hidden="true"></p>
      <div class="heads">
        <p class="h">SOLANA · PUMP.FUN</p>
        <p class="sub">the token, its holders, its deployer and the accounts linked to it, in one case file</p>
        <p class="h">RESEARCH, NOT TRADING</p>
        <p class="sub">with the evidence behind every connection</p>
      </div>
      <div class="sys">
        <p class="dim">Threadline Version 1.7.0</p>
      </div>`;
    gate.prepend(scene);
    const art = scene.querySelector(".scene-art");
    const mk = $("#mark").cloneNode(true); mk.removeAttribute("id"); mk.removeAttribute("style"); mk.className = "mk";
    art.append(mk);
    const cat = el("pre", "cat"); cat.textContent = $("#gate-cat pre").textContent; art.append(cat);
    const sys = scene.querySelector(".sys");
    $$("#gate-sys li").forEach(li => sys.append(el("p", "dim", li.innerHTML)));
    const form = $("#gate-form").cloneNode(true); form.removeAttribute("id");
    form.querySelector(".gate-ask").textContent = "What is your contract:";
    sys.append(form);
    const alt = $(".gate-alt").cloneNode(true); sys.append(alt);
  }

  /* ---------- Code 39 (start/stop *): narrow 1, wide 3 ---------- */
  function barcode(text) {
    const T = { "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw", "5": "wnnwwnnnn",
      "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn", "9": "nnwwnnwnn", "L": "nnwnnnnww", "T": "nnnnwnwwn", "-": "nwnnnnwnw", "*": "nwnnwnwnn" };
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    let x = 0, rects = "";
    for (const ch of `*${text}*`) {
      const p = T[ch]; if (!p) continue;
      for (let i = 0; i < 9; i++) { const w = p[i] === "w" ? 3 : 1; if (i % 2 === 0) rects += `<rect x="${x}" y="0" width="${w}" height="24"/>`; x += w; }
      x += 1;
    }
    svg.setAttribute("viewBox", `0 0 ${x - 1} 24`); svg.setAttribute("preserveAspectRatio", "none");
    svg.style.width = `${(x - 1) * 1.1}px`;
    svg.innerHTML = rects; svg.setAttribute("aria-label", `barcode ${text}`);
    return svg;
  }

  /* ---------- layout that depends on where things landed ---------- */
  function rel(r, base) { return { top: r.top - base.top, left: r.left - base.left, right: r.right - base.left, bottom: r.bottom - base.top, width: r.width, height: r.height }; }
  function place(n, box) { Object.assign(n.style, { top: box.top + "px", left: box.left + "px", width: Math.max(0, box.width) + "px", height: Math.max(0, box.height) + "px" }); }

  function layout() {
    if (PAGE === "case") layoutCase(); else layoutGate();
  }

  function layoutCase() {
    const st = $(".stage.tube"), sr = st.getBoundingClientRect();
    /* 7 · the dead zones */
    const list = $(".index-list"), cat = $("#side-cat"), side = $(".side");
    if (list && cat && side) {
      const a = rel(list.getBoundingClientRect(), sr), c = rel(cat.getBoundingClientRect(), sr), s = rel(side.getBoundingClientRect(), sr);
      place($(".l-side"), { top: a.bottom + 18, left: s.left, width: s.width - 18, height: c.top - a.bottom - 34 });
    }
    const box = $(".room .drawer"), room = $(".room"), motd = $("#motd");
    if (box && room) {
      const b = rel(box.getBoundingClientRect(), sr), r = rel(room.getBoundingClientRect(), sr), m = rel(motd.getBoundingClientRect(), sr);
      place($(".l-room"), { top: b.bottom + 22, left: b.left, width: b.width, height: m.top - b.bottom - 34 });
    }
    /* 4 · the thread */
    const svg = $(".thread-svg"); svg.innerHTML = "";
    if (!on.has("4")) return;
    const id = $("button.ev[data-pulled]"), mod = $(".col .module");
    if (!id || !box) return;
    const origin = id.closest("[data-ev-origin]") || id;
    const ir = rel(id.getBoundingClientRect(), sr), orr = rel(origin.getBoundingClientRect(), sr), br = rel(box.getBoundingClientRect(), sr);
    const mr = rel(mod.getBoundingClientRect(), sr);
    const level = origin.closest(".panel")?.dataset.level || "fact";
    const dash = { fact: "", indication: "7 5", hypothesis: "2 4", weak: "1 6" }[level] || "";
    let y1 = ir.top + ir.height / 2;
    const off = y1 < mr.top + 40 || y1 > mr.bottom - 10;
    y1 = Math.min(Math.max(y1, mr.top + 40), mr.bottom - 10);
    const x1 = orr.right + 5, x3 = br.left, y3 = br.top + 19, gx = Math.round((x1 + x3) / 2);
    const NS = "http://www.w3.org/2000/svg";
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M${x1} ${y1} H${gx} V${y3} H${x3}`);
    if (dash) p.setAttribute("stroke-dasharray", dash);
    svg.append(p);
    const c = document.createElementNS(NS, "circle"); c.setAttribute("class", "end"); c.setAttribute("cx", x1); c.setAttribute("cy", y1); c.setAttribute("r", off ? 0 : 3.2); svg.append(c);
    const s = document.createElementNS(NS, "rect"); s.setAttribute("class", "end"); s.setAttribute("x", x3 - 7); s.setAttribute("y", y3 - 3); s.setAttribute("width", 6); s.setAttribute("height", 6); svg.append(s);
    if (Math.abs(y3 - y1) > 160) {
      const t = document.createElementNS(NS, "text");
      const ty = (y1 + y3) / 2;
      t.setAttribute("x", gx); t.setAttribute("y", ty); t.setAttribute("text-anchor", "middle"); t.setAttribute("dominant-baseline", "central");
      t.setAttribute("transform", `rotate(-90 ${gx} ${ty})`);
      t.textContent = `${level} · ${id.textContent.replace(/[\[\]]/g, "")}`;
      svg.append(t);
    }
  }

  function layoutGate() {
    const page = $(".gate-page"), pr = page.getBoundingClientRect();
    const col = (on.has("8") ? $(".scene .sys") : $(".gate-in"))?.getBoundingClientRect();
    const first = $(".gate").getBoundingClientRect();
    const h = first.height;
    if (on.has("8")) {
      /* with the scene the first screen is full width: the field sits only under the system lines, right of them */
      const sys = rel($(".scene .sys").getBoundingClientRect(), pr);
      place($(".l-gl"), { top: sys.top, left: 900, width: pr.width - 960, height: sys.height });
      $(".l-gr").style.display = "none";
    } else if (col) {
      const c = rel(col, pr);
      $(".l-gr").style.display = "";
      place($(".l-gl"), { top: 40, left: 40, width: c.left - 100, height: h - 80 });
      place($(".l-gr"), { top: 40, left: c.right + 60, width: pr.width - c.right - 100, height: h - 80 });
    }
    /* 8 · stars and the ground, to the art's width */
    const art = $(".scene-art");
    if (art && !art.dataset.drawn && art.getBoundingClientRect().width > 0) {
      art.dataset.drawn = "1";
      const ar = art.getBoundingClientRect(), CW = 9.03, LH = 18;
      const cols = Math.floor(ar.width / CW), rows = Math.ceil(ar.height / LH);
      /* the sky stays out of the figures and the tags, as in the 3Kingdoms login */
      const keep = [...art.querySelectorAll(".mk, .cat, .tg, .say")].map(n => n.getBoundingClientRect())
        .map(r => ({ l: (r.left - ar.left) / CW - 2, r: (r.right - ar.left) / CW + 2, t: (r.top - ar.top) / LH - 1, b: (r.bottom - ar.top) / LH + 1 }));
      const free = (i, r) => !keep.some(k => i >= k.l && i <= k.r && r >= k.t && r <= k.b);
      let seed = 142; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      let out = "";
      for (let r = 0; r < rows; r++) { let line = ""; for (let i = 0; i < cols; i++) { const v = rnd(); line += !free(i, r) ? " " : v < 0.004 ? "*" : v < 0.02 ? "." : v < 0.023 ? ":" : " "; } out += line + "\n"; }
      $(".stars").textContent = out;
      const gw = Math.floor($(".scene .ground").getBoundingClientRect().width / 9.03);
      const top = ("_______.____|" + "_".repeat(Math.max(0, gw - 60)) + ".______.. . ..  .").slice(0, gw);
      let low = "\\__o"; while (low.length < gw - 30) low += rnd() < 0.08 ? (rnd() < 0.4 ? "oo" : "o") : "_";
      low += "o,.. . ..   .";
      $(".scene .ground").textContent = top + "\n" + low.slice(0, gw);
      const rw = Math.floor($(".scene .rule").getBoundingClientRect().width / 9.03);
      const tail = "<research>-<not trading>---";
      $(".scene .rule").innerHTML = "-".repeat(Math.max(0, rw - tail.length)) + tail.replace(/<(\w[\w ]*)>/g, "&lt;<b>$1</b>&gt;");
    }
  }

  /* ---------- the panel ---------- */
  function panel() {
    const p = el("div", ""); p.id = "moves";
    p.innerHTML = `<div class="row"><button data-k="m">MOVES</button><button data-k="0">[0] hoy</button><button data-k="9">[9] todo</button>
      <span class="keys">${MOVES.map(m => `<button data-k="${m.k}" class="${applies(m) ? "" : "na"}"><span class="k">${m.k}</span></button>`).join("")}</span></div>
      <ul>${MOVES.map(m => `<li data-k="${m.k}" class="${applies(m) ? "" : "na"}"><span class="k">${m.k}</span><span class="name">${m.name}</span><span class="ref">${m.ref}</span><span class="what">${applies(m) ? m.what : "(en la otra pantalla)"}</span></li>`).join("")}</ul>`;
    p.addEventListener("click", e => { const b = e.target.closest("[data-k]"); if (b) key(b.dataset.k); });
    document.body.append(p);
  }
  function sync() {
    MOVES.forEach(m => document.body.classList.toggle("m" + m.k, on.has(m.k) && applies(m)));
    $$("#moves [data-k]").forEach(b => b.classList.toggle("on", on.has(b.dataset.k)));
    const u = new URL(location.href); u.searchParams.set("m", [...on].sort().join("")); history.replaceState(null, "", u);
    requestAnimationFrame(() => requestAnimationFrame(layout));
  }
  function enter() {
    document.body.classList.remove("entering"); void document.body.offsetWidth; document.body.classList.add("entering");
    setTimeout(() => { document.body.classList.remove("entering"); layout(); }, 1500);
  }
  function key(k) {
    if (k === "m") { $("#moves").classList.toggle("open"); return; }
    if (k === "0") on = new Set();
    else if (k === "9") on = new Set(MOVES.filter(applies).map(m => m.k));
    else if (MOVES.some(m => m.k === k)) { on.has(k) ? on.delete(k) : on.add(k); if (k === "2" && on.has("2")) enter(); }
    sync();
  }
  addEventListener("keydown", e => { if (e.metaKey || e.ctrlKey || e.altKey || e.target.matches?.("input, textarea")) return; if (/^[0-9m]$/.test(e.key)) key(e.key); });
  addEventListener("resize", () => { const a = $(".scene-art"); if (a) delete a.dataset.drawn; layout(); });

  buildCommon();
  if (PAGE === "case") buildCase(); else buildGate();
  panel();
  if (qs.has("panel")) $("#moves").classList.add("open");
  sync();
  if (on.has("2")) enter();
  document.fonts?.ready.then(() => { const a = $(".scene-art"); if (a) delete a.dataset.drawn; layout(); });
})();
