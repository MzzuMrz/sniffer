import { useEffect, useRef, useState } from "react";

/** Copies the text of `target` (a ref). Where the clipboard is blocked it selects the text instead. */
export function CopyButton({ target, children, ...props }) {
  const [label, setLabel] = useState(null);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);

  function copy() {
    const el = target.current;
    if (!el) return;
    const done = () => {
      setLabel("Copied");
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setLabel(null), 1400);
    };
    const select = () => {
      const range = document.createRange();
      range.selectNodeContents(el);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      setLabel("Selected");
    };
    try { navigator.clipboard.writeText(el.textContent).then(done, select); } catch { select(); }
  }

  return <button type="button" {...props} onClick={copy}>{label ?? children}</button>;
}
