/* Maqueta «lo fundamental»: la app real en el iframe y, por módulo, su versión fundamental. En pantalla
   queda lo que contesta la pregunta del módulo; el resto pasa al PDF, que se vuelve la versión detallada.
   Cada movimiento es una clase mkN en el <html> de la app (essentials-moves.css). Del DOM de React solo se
   tocan atributos data-*. */
const MOVES = [
  { k: "1", name: "resumen", page: "summary", what: "Quedan: looks off, los hallazgos (facts, indications, hypotheses), needs context y still to check (la regla: las lagunas se ven). Al PDF: looks fine, la línea de tiempo y la nota final." },
  { k: "2", name: "overview", page: "overview", what: "Quedan seis filas del token (mint, created, market cap, liquidity, holders, deployer). Al PDF: network, launchpad, volume 24h, public links, los chips, el cartel que remite al resumen y su still to check (ya está en el resumen)." },
  { k: "3", name: "holders", page: "holders", what: "Quedan la barra de supply, el mapa, el porqué del vínculo elegido y los grupos. Al PDF: el subtítulo y la lista de vínculos que repite el mapa (el mapa se recorre con Tab)." },
  { k: "4", name: "security", page: "security", what: "Cada chequeo en una línea: su marca, su nombre y su resultado. Al PDF: la explicación y la fuente de cada uno, la leyenda y el subtítulo." },
  { k: "5", name: "deployer", page: "deployer", what: "Quedan el perfil y el patrón entre lanzamientos (con su nivel). Al PDF: la tabla de tokens creados, el criterio del patrón, la atribución, las conexiones documentadas y el subtítulo." },
  { k: "6", name: "funding", page: "funding", what: "Queda el rastro: cuándo, de dónde a dónde, cuánto y su etiqueta. Al PDF: la nota de cada salto, la leyenda y el subtítulo." },
  { k: "7", name: "social", page: "social", what: "Quedan la cuenta, sus nombres y los posts contra los eventos onchain. Al PDF: el aviso de las fechas, la nota final y el subtítulo." },
  { k: "8", name: "pdf detallado", what: "El comando de exportar dice «detailed pdf». Al implementarlo, el PDF suma lo que hoy le falta y sale de la pantalla: las líneas del resumen (looks off, needs context, looks fine), la línea de tiempo y los posts de social." },
];
const PAGES = ["summary", "overview", "holders", "security", "deployer", "funding", "social"];
const ALL = MOVES.map(m => m.k).join("");

const qs = new URLSearchParams(location.search);
let on = new Set((qs.get("m") ?? ALL).split("").filter(k => MOVES.some(m => m.k === k)));
let page = PAGES.includes(qs.get("p")) ? qs.get("p") : "summary";
let device = qs.get("d") === "phone" ? "phone" : "desk";

const $ = s => document.querySelector(s);
const frame = $("#app");
const tip = $("#tip");
const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

function chip(label, { pressed, title, onClick, kbd }) {
  const b = document.createElement("button");
  b.type = "button";
  b.innerHTML = kbd ? `<kbd>${kbd}</kbd>${label}` : label;
  if (title) b.title = title;
  b.setAttribute("aria-pressed", String(Boolean(pressed)));
  b.addEventListener("click", onClick);
  return b;
}
function renderBar() {
  const pages = $("#pages");
  pages.replaceChildren(...PAGES.map(p => chip(p, { pressed: page === p, onClick: () => go(p) })));
  const moves = $("#moves");
  moves.replaceChildren(...MOVES.map(m => {
    const b = chip(m.name, { kbd: m.k, pressed: on.has(m.k), title: `Alt+${m.k}`, onClick: () => press(m.k) });
    b.addEventListener("mouseenter", () => showTip(m));
    b.addEventListener("focus", () => showTip(m));
    b.addEventListener("mouseleave", hideTip);
    b.addEventListener("blur", hideTip);
    return b;
  }));
  $("#presets").replaceChildren(
    chip("hoy", { kbd: "0", pressed: on.size === 0, title: "Alt+0: la app como está", onClick: () => press("0") }),
    chip("todo", { kbd: "9", pressed: on.size === MOVES.length, title: "Alt+9: los ocho", onClick: () => press("9") }),
  );
  $("#devices").replaceChildren(
    chip("escritorio", { pressed: device === "desk", onClick: () => setDevice("desk") }),
    chip("teléfono", { pressed: device === "phone", title: "Alt+P · 375 × 812", onClick: () => setDevice("phone") }),
  );
  document.body.dataset.d = device;
}
function showTip(m) {
  tip.innerHTML = `<b>${m.k} · ${m.name}</b><br>${esc(m.what)}`;
  tip.hidden = false;
}
function hideTip() { tip.hidden = true; }
$("#all").innerHTML = `<ol>${MOVES.map(m => `<li><b>${m.name}</b>. ${esc(m.what)}</li>`).join("")}</ol>
  <p>En pantalla queda lo que contesta la pregunta de cada módulo; la prueba sigue a un clic ([E-03] abre su transacción). Lo demás va al PDF, que pasa a ser la versión detallada. Alt+1–8 prende o apaga uno · Alt+0 hoy · Alt+9 todo · Alt+P teléfono. Se navega con el índice de la app o con los botones de arriba.</p>`;
$("#all-btn").addEventListener("click", e => {
  const box = $("#all");
  box.hidden = !box.hidden;
  e.currentTarget.setAttribute("aria-expanded", String(!box.hidden));
});

function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.set("m", [...on].sort().join(""));
  u.searchParams.set("p", page);
  u.searchParams.set("d", device);
  history.replaceState(null, "", u);
}
function press(k) {
  if (k === "0") on = new Set();
  else if (k === "9") on = new Set(ALL.split(""));
  else if (on.has(k)) on.delete(k);
  else on.add(k);
  apply();
  renderBar();
  syncUrl();
}
function go(p) {
  page = p;
  const w = frame.contentWindow;
  if (w && /[?&]case=/.test(w.location.search)) w.location.hash = p;
  else frame.src = `/?case=0142#${p}`;
  renderBar();
  syncUrl();
}
function setDevice(d) { device = d; renderBar(); syncUrl(); }

const doc = () => frame.contentDocument;
function apply() {
  const html = doc()?.documentElement;
  if (!html) return;
  for (const m of MOVES) html.classList.toggle(`mk${m.k}`, on.has(m.k));
}
/* Rows of a key-value list carry their key, so a row can be kept or sent to the PDF by name. */
function tweak() {
  const d = doc();
  if (!d?.body) return;
  for (const dt of d.querySelectorAll(".kv dt")) {
    const k = dt.textContent.trim();
    if (dt.dataset.row !== k) dt.dataset.row = k;
    const dd = dt.nextElementSibling;
    if (dd && dd.tagName === "DD" && dd.dataset.row !== k) dd.dataset.row = k;
  }
  for (const l of d.querySelectorAll(".panel > .label")) {
    const t = l.textContent.trim().toLowerCase();
    if (l.parentElement.dataset.panel !== t) l.parentElement.dataset.panel = t;
  }
  const hash = frame.contentWindow.location.hash.slice(1);
  if (PAGES.includes(hash) && hash !== page) { page = hash; renderBar(); syncUrl(); }
}
let tick = 0;
const schedule = () => { cancelAnimationFrame(tick); tick = requestAnimationFrame(tweak); };

function onKey(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  const digit = /^Digit(\d)$/.exec(e.code);
  if (digit) press(digit[1]);
  else if (e.code === "KeyP") setDevice(device === "phone" ? "desk" : "phone");
  else return;
  e.preventDefault();
  e.stopPropagation();
}
window.addEventListener("keydown", onKey, true);

frame.addEventListener("load", () => {
  const d = doc();
  if (!d) return;
  if (!d.getElementById("mk-css")) {
    const link = d.createElement("link");
    link.id = "mk-css";
    link.rel = "stylesheet";
    link.href = `/mockups/essentials-moves.css?v=${Date.now()}`;
    d.head.append(link);
  }
  apply();
  tweak();
  new MutationObserver(schedule).observe(d.body, { childList: true, subtree: true, characterData: true });
  frame.contentWindow.addEventListener("keydown", onKey, true);
  frame.contentWindow.addEventListener("hashchange", schedule);
});

renderBar();
syncUrl();
frame.src = `/?case=0142#${page}`;
