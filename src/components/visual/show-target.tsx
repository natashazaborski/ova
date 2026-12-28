"use client";

import { useId, useRef } from "react";
import { flushSync } from "react-dom";
import type { SectionId } from "@/lib/visual/registry";
import type { VisualAction } from "@/lib/visual/state";
import { Icon } from "../icons";
import { FigurePanel } from "./figure-panel";
import { scrollBehavior, useWide } from "./use-wide";
import { useVisual } from "./visual-context";

/** The buttons that belong to one section of the guide. */
export function ShowTargets({ section }: { section: SectionId }) {
  const { targets } = useVisual();
  return (
    <div className="mt-6 flex flex-wrap gap-2.5">
      {targets
        .filter((t) => t.section === section)
        .map((t) => (
          <ShowTarget key={t.id} id={t.id} action={t.action} send={{ type: "focus", targetId: t.id }} />
        ))}
    </div>
  );
}

/** On small screens the 3D view opens from the first screen of a guide. */
export function ShowModel() {
  const { can3d } = useVisual();
  const wide = useWide();
  if (!can3d || wide) return null;
  return (
    <div className="mt-5 lg:hidden">
      <ShowTarget id="model" action="View in 3D" send={{ type: "mode", mode: "3d" }} />
    </div>
  );
}

function ShowTarget({ id, action, send }: { id: string; action: string; send: VisualAction }) {
  const { title, state, dispatch, openAt, setOpenAt } = useVisual();
  const wide = useWide();
  const trigger = useRef<HTMLButtonElement>(null);
  const figure = useRef<HTMLElement>(null);
  const readingPosition = useRef(0);
  const figureId = useId();
  const open = !wide && openAt === id;
  const on = state.targetId === id && (wide || open);

  const show = () => {
    dispatch(send);
    if (wide) return;
    readingPosition.current = window.scrollY;
    flushSync(() => setOpenAt(id));
    figure.current?.focus({ preventScroll: true });
    trigger.current?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
  };
  const close = () => {
    flushSync(() => {
      setOpenAt(null);
      dispatch({ type: "reset" });
    });
    trigger.current?.focus({ preventScroll: true });
    if (!wide) window.scrollTo({ top: readingPosition.current, behavior: "instant" });
  };

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-pressed={on}
        aria-controls={open ? figureId : undefined}
        onClick={on ? close : show}
        className={`inline-flex min-h-[48px] scroll-mt-[calc(var(--header-height)+64px)] items-center gap-2.5 rounded-full border-[1.5px] py-2 pr-5 pl-4 text-left leading-tight font-semibold transition-colors ${on ? "border-action bg-action text-white" : "border-action text-action hover:bg-action/8"}`}
      >
        <Icon name="target" className="size-5" />
        {action}
      </button>
      {open && (
        <figure
          ref={figure}
          id={figureId}
          tabIndex={-1}
          aria-label={`${title} illustration`}
          onKeyDown={(e) => e.key === "Escape" && close()}
          className="-mx-[16px] w-[calc(100%+32px)] bg-stage px-[16px] pt-2 pb-5 outline-none md:mx-0 md:w-full"
        >
          <FigurePanel inline />
          <div className="mt-2 text-center">
            <button type="button" onClick={close} className="btn btn-primary">
              <Icon name="back" /> Return to reading
            </button>
          </div>
        </figure>
      )}
    </>
  );
}
