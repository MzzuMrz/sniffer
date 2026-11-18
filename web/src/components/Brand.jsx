/* Brand: the 16 px icon (the logotype's s), the terminal's cat and the MUD's heads. The logotype itself,
   "sniffer" in CP437 blocks, lives in Logotype.jsx. */

/* The logotype's s on the 16 px grid, without its stripes: the favicon, the footer and the report's pages. */
export const ICON_PATH = "M6 2h6v1h-6zM4 3h9v1h-9zM3 4h4v1h-4zM11 4h3v1h-3zM3 5h4v1h-4zM12 5h2v1h-2zM3 6h6v1h-6zM4 7h9v1h-9zM4 8h9v1h-9zM8 9h6v1h-6zM3 10h2v1h-2zM10 10h4v1h-4zM3 11h3v1h-3zM10 11h4v1h-4zM4 12h9v1h-9zM5 13h6v1h-6z";

/** The 16 px icon: the logotype's s. */
export function MarkIcon() {
  return (
    <svg className="mk" viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true">
      <path d={ICON_PATH} />
    </svg>
  );
}

/* The cat lives in the terminal (board p.5): line art in plain characters, as `cat cat.txt` prints it.
   Never an illustration, never pixels: the same characters as everything else on the screen. */
export const ASCII_CAT = [
  "  /\\         /\\",
  " /  '.     .'  \\",
  ";     '---'     ;",
  "|   .       .   |",
  "|  (*)     (*)  |     .",
  ";      .w.      ;    / \\",
  " '.           .'    |   |",
  "   ;'-.,_,.-';      ;   ;",
  "  /    : :    \\    /   /",
  " ;     : :     ;  /   /",
  " |     : :     | /   /",
  " '.___.' '.___.'-'  '"
].join("\n");

/** The terminal's cat: the command that prints it, the cat, and one short line from it. */
export function AsciiCat({ says, where = "~", id }) {
  return (
    <figure className="ascii-cat" id={id}>
      <p className="ps1" aria-hidden="true"><span className="who">sniffer</span>:<span className="where">{where}</span>$ cat cat.txt</p>
      <pre aria-hidden="true">{ASCII_CAT}</pre>
      {says ? <figcaption>{says}</figcaption> : null}
    </figure>
  );
}

/** A section's head as a MUD prints it: -=( RULES )=-. The marks are drawn, the word is read. */
export function MudHead({ children, as: Tag = "p", id }) {
  return <Tag className="mud" id={id}>{children}</Tag>;
}
