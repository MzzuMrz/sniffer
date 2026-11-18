/* The case's address book (contract C01): every short form a module shows (`5Lf1…a9F3`) with its whole
   address, as each module payload carries it in `addresses`. The app joins the books of the modules it
   reads; a form that two modules give two different addresses is dropped, so a copy is never the wrong
   wallet. */

/** `book` joined with `more`: a form already there with another address becomes unknown (null). */
export function joinBooks(book, more) {
  if (!more || typeof more !== "object") return book;
  let out = book;
  for (const [short, full] of Object.entries(more)) {
    if (typeof full !== "string") continue;
    const had = out[short];
    if (had === full || had === null) continue;
    out = out === book ? { ...book } : out;
    out[short] = had === undefined ? full : null;
  }
  return out;
}

const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const patterns = new WeakMap();

/** The text in pieces: plain strings, and `{ short, full }` for each wallet the book knows. */
export function splitWallets(text, book) {
  if (typeof text !== "string" || !book) return [text];
  const known = Object.keys(book).filter(k => book[k]);
  if (!known.length) return [text];
  let re = patterns.get(book);
  if (!re) {
    /* Longest first, so a long form (poisoning) wins over a short one that starts it. */
    re = new RegExp(known.sort((a, b) => b.length - a.length).map(escape).join("|"), "g");
    patterns.set(book, re);
  }
  const out = [];
  let at = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > at) out.push(text.slice(at, m.index));
    out.push({ short: m[0], full: book[m[0]] });
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(text.slice(at));
  return out.length ? out : [text];
}
