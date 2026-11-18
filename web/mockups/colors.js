/* Maqueta «lo fundamental»: la app real en el iframe y, por módulo, su versión fundamental. En pantalla
   queda lo que contesta la pregunta del módulo; el resto pasa al PDF, que se vuelve la versión detallada.
   Cada movimiento es una clase mkN en el <html> de la app (essentials-moves.css). Del DOM de React solo se
   tocan atributos data-*. */
const MOVES = [
  { k: "1", name: "marcas", what: "Las marcas -=( )=- de cada título pasan del gris de las líneas al teal de la línea meta. El texto del título sigue blanco: el color está en el marco, como en un MUD." },
  { k: "2", name: "banda", what: "Cada título se apoya en la banda teal que se desvanece hacia la derecha, la misma que hay detrás del ticker $GRAIN." },
  { k: "3", name: "bloque", what: "Los subtítulos de los paneles (TOKEN, PROFILE, ACCOUNT, GROUPS…) llevan un bloque ▌ teal adelante, el carácter del arte ASCII." },
  { k: "4", name: "fósforo", what: "Los títulos brillan apenas en teal, como el fósforo de un monitor verde-agua. Sin parpadeo." },
  { k: "5", name: "número", what: "En el índice, los números (01.–07.) en teal en vez de gris; el abierto sigue blanco." },
];
const PAGES = ["gate", "summary", "overview", "holders", "security", "deployer", "funding", "social"];
const ALL = MOVES.map(m => m.k).join("");

const qs = new URLSearchParams(location.search);
let on = new Set((qs.get("m") ?? "13").split("").filter(k => MOVES.some(m => m.k === k)));
let page = PAGES.includes(qs.get("p")) ? qs.get("p") : "summary";
const srcOf = p => (p === "gate" ? "/" : `/?case=0142#${p}`);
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
    chip("todo", { kbd: "9", pressed: on.size === MOVES.length, title: "Alt+9: los cinco", onClick: () => press("9") }),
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
  <p>Sin colores nuevos: todo es el teal que la app ya usa (la banda del ticker y la línea meta). Abre con marcas y bloque prendidos. Alt+1–5 prende o apaga uno · Alt+0 hoy · Alt+9 todo · Alt+P teléfono.</p>`;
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
  if (p === "gate") frame.src = "/";
  else if (w && /[?&]case=/.test(w.location.search)) w.location.hash = p;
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
    link.href = `/mockups/colors-moves.css?v=${Date.now()}`;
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
frame.src = srcOf(page);
