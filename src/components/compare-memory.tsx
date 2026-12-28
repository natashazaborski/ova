"use client";

import Link from "next/link";
import { useEffect, useRef, type ReactNode } from "react";
import { clearReturnPoint, readReturnPoint, saveReturnPoint } from "@/lib/client/return-point";

const frameKey = (element: Element | null) => element?.getAttribute("data-return-key") ?? "";

/**
 * Restores scroll position and focus after a guide visit, whether the reader
 * used "Back to comparison" or the browser's Back button. If memory was lost
 * to a reload, the row named in the URL is used instead.
 */
export function CompareMemory({ pair, row, children }: { pair: string; row?: string; children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const point = readReturnPoint(pair);
    if (!point && !row) return;
    let tries = 0;
    let frame = 0;
    const restore = () => {
      const items = [...(root.current?.querySelectorAll<HTMLElement>("[data-return-key]") ?? [])];
      const target = items.find((el) => frameKey(el) === (point?.focusKey ?? row));
      if (!target) return;
      if (point) window.scrollTo({ top: point.scrollY, behavior: "instant" });
      else target.scrollIntoView({ block: "start", behavior: "instant" });
      target.focus({ preventScroll: true });
      // The router may adjust scroll just after this, so hold for a few frames.
      if (++tries < 6) frame = requestAnimationFrame(restore);
      else clearReturnPoint();
    };
    frame = requestAnimationFrame(restore);
    return () => cancelAnimationFrame(frame);
  }, [pair, row]);

  return <div ref={root}>{children}</div>;
}

/** A guide link that remembers which row the reader left from. */
export function GuideLink({ pair, focusKey, href, label, className, children }: { pair: string; focusKey: string; href: string; label?: string; className?: string; children: ReactNode }) {
  return (
    <Link href={href} aria-label={label} data-return-key={focusKey} className={className} onClick={() => saveReturnPoint({ pair, focusKey, scrollY: window.scrollY })}>
      {children}
    </Link>
  );
}
