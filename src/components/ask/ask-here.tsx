"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import type { AskContext } from "@/lib/ask/types";
import type { MethodId } from "@/lib/content/ids";
import { Icon } from "../icons";
import { useActiveSlot, useAsk, useQuiet } from "./ask-provider";
import type { AskFigure, AskPageInfo } from "./ask-types";

/** Tells Ask Ova which page and methods are being read. */
export function AskPage({ kind, methods, back }: AskPageInfo) {
  const { setPage } = useAsk();
  const key = JSON.stringify({ kind, methods, back });
  useEffect(() => setPage(JSON.parse(key) as AskPageInfo), [key, setPage]);
  return null;
}

/** The section's own way in. The answer opens right here, under what it is about. */
export function AskHere({ id, topic, label, methodId = null, className = "" }: { id: string; topic: AskContext["topic"]; label: string; methodId?: MethodId | null; className?: string }) {
  const { addSlot, open } = useAsk();
  const active = useActiveSlot() === id;
  const root = useRef<HTMLDivElement>(null);
  const mount = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const section = root.current?.closest<HTMLElement>("section, header, figure") ?? root.current;
    if (!section || !mount.current) return;
    return addSlot({ id, mount: mount.current, section, methodId, topic, label });
  }, [addSlot, id, methodId, topic, label]);
  return (
    <div ref={root} data-print="hide" className={className}>
      {/* Kept in place while open, so focus has somewhere to return to. */}
      <button type="button" data-ask-open aria-expanded={active} aria-label={`Ask about ${label}`} onClick={(e) => open({ slotId: id, trigger: e.currentTarget })} className={`link-action text-[0.9375rem] ${active ? "lg:sr-only" : ""}`}>
        <Icon name="ask" className="size-[18px]" /> Ask about this
      </button>
      <div ref={mount} />
    </div>
  );
}

/** Registers a figure. The newest handlers are always the ones used. */
export function useAskFigure(figure: AskFigure) {
  const { addFigure } = useAsk();
  const latest = useRef(figure);
  useLayoutEffect(() => {
    latest.current = figure;
  });
  const { key } = figure;
  const plays = Boolean(figure.play);
  useEffect(
    () =>
      addFigure({
        key,
        element: () => latest.current.element(),
        fit: (a) => latest.current.fit(a),
        show: (a) => latest.current.show(a),
        play: plays ? (a) => latest.current.play?.(a) : undefined,
        solid: (a) => latest.current.solid?.(a) ?? null,
        scene: () => latest.current.scene(),
        order: (o) => latest.current.order(o),
        mark: () => latest.current.mark(),
        save: () => latest.current.save(),
      }),
    [addFigure, key, plays],
  );
}

export function AskButton({ className, children }: { className: string; children: React.ReactNode }) {
  const { open } = useAsk();
  return (
    <button type="button" aria-label="Ask Ova" onClick={(e) => open({ trigger: e.currentTarget })} className={className}>
      {children}
    </button>
  );
}

/** Asks about one named part, from the figure that shows it. */
export function AskAbout({ slotId, phrase, methodId }: { slotId: string; phrase: string; methodId?: MethodId }) {
  const { open } = useAsk();
  const quiet = useQuiet();
  if (quiet) return null;
  return (
    <button type="button" onClick={(e) => open({ slotId, phrase, trigger: e.currentTarget, ...(methodId ? { methodId } : {}) })} className="link-action text-[0.9375rem]">
      <Icon name="ask" className="size-4" /> Ask about this
    </button>
  );
}
