"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { Icon } from "./icons";

/** Opens a figure under the paragraph, then puts the reader back exactly. */
export function ShowFigure({ caption, children }: { caption: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const figure = useRef<HTMLElement>(null);
  const readingPosition = useRef(0);
  const id = useId();

  const show = () => {
    readingPosition.current = window.scrollY;
    flushSync(() => setOpen(true));
    figure.current?.focus({ preventScroll: true });
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    figure.current?.scrollIntoView({ block: "nearest", behavior: calm ? "auto" : "smooth" });
  };
  const hide = () => {
    flushSync(() => setOpen(false));
    trigger.current?.focus({ preventScroll: true });
    window.scrollTo({ top: readingPosition.current, behavior: "instant" });
  };

  return (
    <div className="mt-5">
      <button ref={trigger} type="button" aria-expanded={open} aria-controls={id} onClick={open ? hide : show} className="btn btn-quiet">
        {open ? "Hide diagram" : "Show me on a diagram"}
      </button>
      <figure
        ref={figure}
        id={id}
        hidden={!open}
        tabIndex={-1}
        aria-labelledby={`${id}-caption`}
        onKeyDown={(e) => e.key === "Escape" && hide()}
        className="mt-4 rounded-card border border-rule bg-surface p-3 sm:p-5"
      >
        {open && children}
        <figcaption id={`${id}-caption`} className="mt-4 text-[0.9375rem] text-ink-soft">
          {caption}
        </figcaption>
        <button type="button" onClick={hide} className="link-action mt-1">
          <Icon name="back" className="size-4" /> Back to reading
        </button>
      </figure>
    </div>
  );
}
