import { cloneElement, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function AddressTooltip({ address, hint = "Click the address to copy", children }) {
  const id = useId();
  const anchor = useRef(null);
  const tooltip = useRef(null);
  const timer = useRef(0);
  const hovered = useRef(false);
  const focused = useRef(false);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);

  useEffect(() => () => clearTimeout(timer.current), []);

  useLayoutEffect(() => {
    if (!open || !address) return;
    const place = () => {
      const trigger = anchor.current.getBoundingClientRect();
      const bubble = tooltip.current.getBoundingClientRect();
      const margin = 8;
      const left = Math.max(margin, Math.min(trigger.left, window.innerWidth - bubble.width - margin));
      const below = trigger.bottom + margin;
      const top = below + bubble.height <= window.innerHeight - margin ? below : trigger.top - bubble.height - margin;
      setPosition({ left, top: Math.max(margin, Math.min(top, window.innerHeight - bubble.height - margin)) });
    };
    const dismiss = event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.addEventListener("keydown", dismiss, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("keydown", dismiss, true);
    };
  }, [open, address]);

  if (!address) return children;

  const show = event => {
    anchor.current = event.currentTarget;
    clearTimeout(timer.current);
    setOpen(true);
  };
  const leave = () => {
    hovered.current = false;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!hovered.current && !focused.current) setOpen(false);
    }, 120);
  };

  return (
    <>
      {cloneElement(children, {
        title: undefined,
        "aria-describedby": [children.props["aria-describedby"], open ? id : null].filter(Boolean).join(" ") || undefined,
        onMouseEnter: event => {
          hovered.current = true;
          show(event);
          children.props.onMouseEnter?.(event);
        },
        onMouseLeave: event => {
          leave();
          children.props.onMouseLeave?.(event);
        },
        onFocus: event => {
          focused.current = true;
          show(event);
          children.props.onFocus?.(event);
        },
        onBlur: event => {
          focused.current = false;
          if (!hovered.current) setOpen(false);
          children.props.onBlur?.(event);
        },
      })}
      {open && createPortal(
        <div className="address-tooltip" id={id} role="tooltip" ref={tooltip}
          style={position || { visibility: "hidden" }}
          onMouseEnter={() => { hovered.current = true; clearTimeout(timer.current); }}
          onMouseLeave={leave}>
          <code>{address}</code>
          {hint ? <span>{hint}</span> : null}
        </div>,
        document.body,
      )}
    </>
  );
}
