/* Maqueta «limpieza»: la app real en el iframe (mismo origen, el dev server de Vite) y, encima, ocho
   movimientos que se prenden y apagan. Cada movimiento es una clase mkN en el <html> de la app; los
   estilos están en clean-moves.css. Lo único que se toca del DOM de React son atributos data-*, que
   React no administra: nada de nodos movidos ni reemplazados. */
const MOVES = [
  { k: "1", name: "letra", what: "El piso sube: se lee a 18 px, lo secundario a 16, nada que haya que leer por debajo de 14–15. VT323 queda solo como display (cabezas, ticker, el prompt del gate); el índice, las líneas meta y el pie pasan a la cara de lectura. El gris del texto sube un escalón.", why: "«letra chica»: hoy ~35% de las palabras están entre 11 y 13 px, y VT323 a 20 px se ve como 13." },
  { k: "2", name: "una vez", what: "Cada cosa se dice una vez por pantalla. Fuera: las cinco palabras de la escena ([solana] [read-only]…), <research>-<not trading>, la segunda cabeza del gate, el subtítulo del resumen («No score and no recommendation»), [case-0142] y [the answer] de la retícula, el $GRAIN repetido en watch y el «cat cat.txt». Solo lectura / sin consejo queda en el pie.", why: "«palabras abundantes»: read-only / no advice / not trading aparecen 5–6 veces entre gate y caso; el número de caso, cuatro." },
  { k: "3", name: "sin manual", what: "La interfaz deja de explicarse. Fuera: las líneas <Entering…> del gate y del caso, las líneas de sistema (queda «Demo · fictional data»), la frase del gato en el caso, el párrafo de instrucciones del juego, las explicaciones largas de las reglas (quedan sus títulos) y el changelog del gate.", why: "Un usuario nuevo no lee instrucciones: aprende tocando. Hoy hay tres textos que dicen «pegá un contrato»." },
  { k: "4", name: "corchetes", long: "corchetes = prueba", what: "Los corchetes vuelven a decir una sola cosa: evidencia ([E-03]), como decía la regla original. Las teclas se dibujan como tecla (en vez de [w]), las palabras de la retícula y de la escena pierden el corchete, las reglas pierden el [·], y las marcas -=( )=- de las cabezas bajan al gris de las líneas. Las marcas de chequeo [!] [~] [·] se quedan (son la gramática del paso 2).", why: "«sucia»: hoy los corchetes significan seis cosas (prueba, tecla, tipo de nodo, etiqueta, dato, adorno)." },
  { k: "5", name: "aire", what: "Sin textura que no se lee: fuera el cielo de estrellas, la grilla de puntos de la retícula, la regla punteada bajo el suelo y las scanlines. Interlineado de lectura (1,5), más espacio entre bloques y una medida de 68 caracteres en el resumen.", why: "«sucia»: puntos, estrellas y rayas compiten con el texto en el mismo gris." },
  { k: "6", name: "una acción", only: "gate", what: "El primer pantallazo del gate dice una cosa y pide una: el logotipo y el gato, una frase de qué es, y el prompt grande con un botón de verdad (Investigate →, el único bloque invertido de la página). Debajo, la tecla e para el ejemplo y la marca de demo.", why: "«poco intuitiva»: hoy el prompt es una línea fina a la izquierda bajo dos cabezas centradas, y el botón es una palabra cian de 20 px en VT323." },
  { k: "7", name: "respuesta primero", long: "la respuesta primero", only: "case", what: "Al abrir el caso se ve la respuesta, no el marco: la retícula se ciñe a un banner SUMMARY chico y sin palabras, la pregunta a 22 px, y «Looks off» abre con su borde rojo, a 21 px, con el «why» pegado a la línea.", why: "Hoy la primera línea de la respuesta empieza a 460 px del borde, debajo de un banner de 140 px." },
  { k: "8", name: "índice", long: "índice en palabras", only: "case", what: "El costado es un índice que se lee: número y nombre (Summary, Holders…). Sin [ANS]/[INV]/[ACT], sin árbol ni medidores; el glifo solo cuando el nodo no está completo; las herramientas aparte, bajo «tools». El gato se queda en el gate.", why: "Hoy cada fila del índice tiene seis piezas (árbol, tipo, número, placa, medidor, glifo) para un usuario que no sabe qué es [INV]." },
];
const PAGES = [
  { k: "gate", key: "G", label: "gate", src: "/" },
  { k: "case", key: "C", label: "caso", src: "/?case=0142" },
  { k: "ev", key: "E", label: "caso + prueba", src: "/?case=0142" },
];
const ALL = MOVES.map(m => m.k).join("");

const qs = new URLSearchParams(location.search);
let on = new Set((qs.get("m") ?? ALL).split("").filter(k => MOVES.some(m => m.k === k)));
let page = PAGES.some(p => p.k === qs.get("p")) ? qs.get("p") : "gate";
let device = qs.get("d") === "phone" ? "phone" : "desk";

const $ = s => document.querySelector(s);
const frame = $("#app");
const tip = $("#tip");

/* ---------- the bar ---------- */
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
  pages.querySelectorAll("button").forEach(b => b.remove());
  for (const p of PAGES) pages.append(chip(p.label, { pressed: page === p.k, title: `Alt+${p.key}`, onClick: () => go(p.k) }));

  const moves = $("#moves");
  moves.querySelectorAll("button").forEach(b => b.remove());
  for (const m of MOVES) {
    const b = chip(m.name, { kbd: m.k, pressed: on.has(m.k), title: `Alt+${m.k}`, onClick: () => press(m.k) });
    if (m.only && m.only !== (page === "gate" ? "gate" : "case")) b.style.opacity = "0.45";
    b.addEventListener("mouseenter", () => showTip(m));
    b.addEventListener("focus", () => showTip(m));
    b.addEventListener("mouseleave", hideTip);
    b.addEventListener("blur", hideTip);
    moves.append(b);
  }

  const presets = $("#presets");
  presets.replaceChildren(
    chip("hoy", { kbd: "0", pressed: on.size === 0, title: "Alt+0: todo apagado, la app como está", onClick: () => press("0") }),
    chip("todo", { kbd: "9", pressed: on.size === MOVES.length, title: "Alt+9: los ocho", onClick: () => press("9") }),
  );
  const devices = $("#devices");
  devices.replaceChildren(
    chip("escritorio", { pressed: device === "desk", onClick: () => setDevice("desk") }),
    chip("teléfono", { pressed: device === "phone", title: "Alt+P · 375 × 812", onClick: () => setDevice("phone") }),
  );
  document.body.dataset.d = device;
}
function showTip(m) {
  tip.innerHTML = `<b>${m.k} · ${m.long || m.name}</b>${m.only ? ` <span style="color:var(--gray)">(solo ${m.only === "gate" ? "gate" : "caso"})</span>` : ""}<br>${esc(m.what)}<em>Por qué: ${esc(m.why)}</em>`;
  tip.hidden = false;
}
function hideTip() { tip.hidden = true; }
const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

function renderAll() {
  const box = $("#all");
  box.innerHTML = `<ol>${MOVES.map(m => `<li><b>${m.long || m.name}</b>${m.only ? ` (solo ${m.only === "gate" ? "gate" : "caso"})` : ""}. ${esc(m.what)}<br><span style="color:var(--gray)">Por qué: ${esc(m.why)}</span></li>`).join("")}</ol>
    <p>Alt+1–8 prende o apaga uno · Alt+0 hoy · Alt+9 todo · Alt+G / C / E cambia de página · Alt+P teléfono. La app es la real (mock): se puede navegar, abrir pruebas, jugar. Lo que se elija se reescribe en web/src; esto no es código de la app.</p>`;
}
$("#all-btn").addEventListener("click", e => {
  const box = $("#all");
  box.hidden = !box.hidden;
  e.currentTarget.setAttribute("aria-expanded", String(!box.hidden));
});

/* ---------- state ---------- */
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
function go(k) {
  page = k;
  frame.src = PAGES.find(p => p.k === k).src;
  renderBar();
  syncUrl();
}
function setDevice(d) {
  device = d;
  renderBar();
  syncUrl();
}

/* ---------- the app in the frame ---------- */
const doc = () => frame.contentDocument;
function apply() {
  const html = doc()?.documentElement;
  if (!html) return;
  for (const m of MOVES) html.classList.toggle(`mk${m.k}`, on.has(m.k));
}

/* What CSS cannot do alone: a key's letter without its brackets, a command's words, a tag's words. Only
   data-* attributes, set where they changed; React never reads or writes them. */
function tweak() {
  const d = doc();
  if (!d?.body) return;
  for (const k of d.querySelectorAll(".key")) {
    const m = k.textContent.trim().match(/^\[(.+)\]$/);
    const v = m ? m[1] : "";
    if (k.dataset.k !== v) k.dataset.k = v;
  }
  for (const b of d.querySelectorAll(".cmd")) {
    if (b.querySelector(".key")) continue;
    const first = b.firstChild;
    const m = first && first.nodeType === 3 ? first.nodeValue.match(/^\[([^\]+-][^\]]*)\]\s?([\s\S]*)$/) : null;
    if (!m) { if (b.dataset.mkK) { delete b.dataset.mkK; delete b.dataset.mkRest; } continue; }
    if (b.dataset.mkK !== m[1]) b.dataset.mkK = m[1];
    if (b.dataset.mkRest !== m[2].trim()) b.dataset.mkRest = m[2].trim();
  }
  for (const r of d.querySelectorAll(".reticle .rt")) {
    const p = r.textContent.replace(/^\[|\]$/g, "");
    if (r.dataset.plain !== p) r.dataset.plain = p;
  }
  /* The app moves from the gate to the case without a load: the bar follows. */
  const inCase = /[?&]case=/.test(frame.contentWindow.location.search) || Boolean(d.querySelector(".stage.tube"));
  if (inCase && page === "gate") { page = "case"; renderBar(); syncUrl(); }
}

let frameTick = 0;
function schedule() {
  cancelAnimationFrame(frameTick);
  frameTick = requestAnimationFrame(tweak);
}

function onKey(e) {
  if (!e.altKey || e.ctrlKey || e.metaKey) return;
  const digit = /^Digit(\d)$/.exec(e.code);
  const letter = /^Key([A-Z])$/.exec(e.code);
  if (digit) press(digit[1]);
  else if (letter && PAGES.some(p => p.key === letter[1])) go(PAGES.find(p => p.key === letter[1]).k);
  else if (letter && letter[1] === "P") setDevice(device === "phone" ? "desk" : "phone");
  else return;
  e.preventDefault();
  e.stopPropagation();
}
window.addEventListener("keydown", onKey, true);

async function openFirstEvidence() {
  for (let i = 0; i < 60; i++) {
    const ev = doc()?.querySelector(".module-view button.ev");
    if (ev) { ev.click(); return; }
    await new Promise(r => setTimeout(r, 150));
  }
}

frame.addEventListener("load", () => {
  const d = doc();
  if (!d) return;
  if (!d.getElementById("mk-css")) {
    const link = d.createElement("link");
    link.id = "mk-css";
    link.rel = "stylesheet";
    link.href = `/mockups/clean-moves.css?v=${Date.now()}`;
    d.head.append(link);
  }
  apply();
  tweak();
  new MutationObserver(schedule).observe(d.body, { childList: true, subtree: true, characterData: true });
  frame.contentWindow.addEventListener("keydown", onKey, true);
  if (page === "ev") openFirstEvidence();
});

renderBar();
renderAll();
syncUrl();
frame.src = PAGES.find(p => p.k === page).src;
