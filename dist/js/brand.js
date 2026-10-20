/* ======================================================================
   Brand: the ASCII mark (same grid as the video and logo exports) and
   the pixel wordmark.
   ====================================================================== */
const MARK = ["############################+:", "###########################+:/", "##########################+:/.", "#########################+:/.", "########################++/.", "#######+                              ./:+", "#######+:                            ./:+#", "#######+:                           ./:+##", "#######+:                         ./:++###", "#######+:                        ./:+#####", "#######+:                        /++######", "#######+:      +::::::::::+      ::#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "#######+:      :##########:      :+#######", "######++/      +::::::::::+      :+#######", "#####+:/.                        :+#######", "###++:/.                         :+#######", "##+:/.                           :+#######", "#+:/.                            :+#######", "+:/.                              +#######", "              ./++########################", "             ./:+#########################", "            ./:+##########################", "            /:+###########################", "            :+############################"];
const COLS = 42, ROWS = 30;

const PIXEL = {
  t: [".....", ".#...", ".#...", "####.", ".#...", ".#...", ".#...", ".#...", ".#..#", "..##."],
  h: ["#....", "#....", "#....", "#.##.", "##..#", "#...#", "#...#", "#...#", "#...#", "#...#"],
  r: [".....", ".....", ".....", "#.##.", "##..#", "#....", "#....", "#....", "#....", "#...."],
  e: [".....", ".....", ".....", ".###.", "#...#", "#...#", "#####", "#....", "#...#", ".###."],
  a: [".....", ".....", ".....", ".###.", "....#", ".####", "#...#", "#...#", "#..##", ".##.#"],
  d: ["....#", "....#", "....#", ".##.#", "#..##", "#...#", "#...#", "#...#", "#..##", ".##.#"],
  l: [".##..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "..#..", "...##"],
  i: ["..#..", ".....", ".....", ".##..", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
  n: [".....", ".....", ".....", "#.##.", "##..#", "#...#", "#...#", "#...#", "#...#", "#...#"]
};

function wordmarkSVG(gap) {
  const word = "threadline", adv = 7, w = word.length * adv - 2;
  let rects = "";
  [...word].forEach((ch, li) => PIXEL[ch].forEach((row, r) => [...row].forEach((v, c) => {
    if (v === "#") rects += `<rect x="${li * adv + c}" y="${r}" width="${1 - gap}" height="${1 - gap}"/>`;
  })));
  return `<svg class="wm" viewBox="0 0 ${w} 10" fill="currentColor" role="img" aria-label="threadline">${rects}</svg>`;
}
document.querySelectorAll(".wm-slot").forEach(el => { el.outerHTML = wordmarkSVG(0.1); });
document.getElementById("foot-mark").textContent = MARK.join("\n");

/* Hero mark: real ASCII text on an integer pixel grid. Characters resolve from noise, then the brackets
   fill with the case's addresses, streaming row by row; the square stays solid because it is the evidence. */
(function heroMark() {
  const pre = document.getElementById("mark");
  const NOISE = "+/:.#=*%";
  const TAPE = "5Lf1qK8vR3mXwT7pZcN2hJ6bYdE4sGa9F3D3a9WkP7tQ2xVn5RbM8cL4yH6jZu7e2c9cTe3NqB5vK8wX2mR7pL4hY6dZs4b7W7Gr4iNqVb2Zk9wXe3TcuYp1mDs8fLh6aRjQ5nKpump";
  const SQ = { r0: 11, r1: 19, c0: 15, c1: 26 };
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
  const cells = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = MARK[r][c] || " ";
    const inSq = r >= SQ.r0 && r <= SQ.r1 && c >= SQ.c0 && c <= SQ.c1;
    cells.push({ r, c, ch, i: r * COLS + c, solid: ch === "#" && !inSq });
  }
  let start = performance.now(), last = 0;

  function ledger(cell, t) {
    if (!cell.solid) return [cell.ch, ""];
    const dir = cell.r % 2 ? 1 : -1, speed = 3 + (cell.r % 3), step = Math.floor(t * speed);
    const k = cell.c + cell.r * 11 + step * dir;
    return [TAPE[((k % TAPE.length) + TAPE.length) % TAPE.length], hash(cell.r, step + cell.c * dir) < 0.12 ? "g" : ""];
  }
  function glyph(cell, t) {
    if (cell.ch === " ") return [" ", ""];
    if (reduce) return [cell.ch, ""];
    const at = 0.15 + hash(cell.i, 1) * 1.1;
    if (t >= at) return ledger(cell, t);
    return [NOISE[Math.floor(hash(cell.i, Math.floor(t * 18)) * NOISE.length)], t > at - 0.35 ? "g" : "d"];
  }
  function render(now) {
    const t = (now - start) / 1000;
    let html = "";
    for (let r = 0; r < ROWS; r++) {
      let tone = null, run = "";
      const flush = () => { if (run) html += tone ? `<span class="${tone}">${run}</span>` : run; run = ""; };
      for (let c = 0; c < COLS; c++) {
        const [g, tn] = glyph(cells[r * COLS + c], t);
        if (tn !== tone) { flush(); tone = tn; }
        run += g;
      }
      flush();
      if (r < ROWS - 1) html += "\n";
    }
    pre.innerHTML = html;
  }
  /* JetBrains Mono advances 0.6em, so font sizes in steps of 5px give whole-pixel cells. */
  function fit() {
    const box = pre.parentElement, cs = getComputedStyle(box);
    const avail = box.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    let fs = 20;
    while (fs > 5 && COLS * fs * 0.6 > avail) fs -= 5;
    pre.style.fontSize = fs + "px";
    pre.style.lineHeight = Math.round(fs * 0.6 / 0.6875) + "px";
  }
  function loop(now) {
    if (now - last > 1000 / 15) { render(now); last = now; }   // 15 fps reads as typed text, not video
    requestAnimationFrame(loop);
  }
  pre.addEventListener("click", () => { start = performance.now(); });
  window.addEventListener("resize", () => { fit(); render(performance.now()); });
  fit(); render(performance.now() + 99999);
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
    fit();
    start = performance.now();
    if (reduce) render(start); else requestAnimationFrame(loop);
  });
})();
