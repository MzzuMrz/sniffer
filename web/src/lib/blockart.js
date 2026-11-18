/* Block art: CP437 text drawn as VGA pixels in an SVG, the same way for the logotype and the cat.
   A cell is 8×16. █ ▀ ▄ are blocks; ░ ▒ ▓ are 1-px stripes (a quarter, half, three quarters); │ is the
   2-px stroke of the VGA box line; : is the VGA colon's two dots. The text is the source of truth. */

export const CELL_W = 8, CELL_H = 16;
const BLOCK = { "█": [0, 16], "▀": [0, 8], "▄": [8, 8] };
const STRIPES = { "░": [1, 5], "▒": [0, 2, 4, 6], "▓": [0, 1, 2, 4, 5, 6] };

/**
 * The two path strings of a picture: the solid blocks (each run of one glyph merged, plus the lines and
 * dots) and the stripes.
 * @param {(row: number, col: number) => string} charAt
 * @param {number} rows
 * @param {number} cols
 */
export function blockPaths(charAt, rows, cols) {
  let solid = "", shade = "";
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols;) {
      const ch = charAt(r, c);
      const block = BLOCK[ch];
      if (block) {
        let n = 1;
        while (c + n < cols && charAt(r, c + n) === ch) n++;
        solid += `M${c * CELL_W} ${r * CELL_H + block[0]}h${n * CELL_W}v${block[1]}h${-n * CELL_W}z`;
        c += n;
        continue;
      }
      if (ch === "│") solid += `M${c * CELL_W + 3} ${r * CELL_H}h2v${CELL_H}h-2z`;
      else if (ch === ":") solid += `M${c * CELL_W + 3} ${r * CELL_H + 4}h2v2h-2zM${c * CELL_W + 3} ${r * CELL_H + 10}h2v2h-2z`;
      else for (const x of STRIPES[ch] || []) shade += `M${c * CELL_W + x} ${r * CELL_H}h1v${CELL_H}h-1z`;
      c++;
    }
  }
  return { solid, shade };
}

/** A picture given as lines of text, padded to `cols`, as a cell lookup. */
export function gridOf(lines, cols) {
  const grid = lines.map(l => [...l.padEnd(cols, " ")]);
  return (r, c) => (grid[r] ? grid[r][c] : " ") || " ";
}
