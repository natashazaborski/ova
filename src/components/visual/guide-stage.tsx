"use client";

import { FigurePanel } from "./figure-panel";
import { useWide } from "./use-wide";

/** The figure that stays beside the text on wide screens. */
export function GuideStage() {
  const wide = useWide();
  return (
    <aside aria-label="Illustration" className="hidden bg-stage lg:block">
      <div className="sticky top-[calc(var(--header-height)+49px)] flex h-[calc(100dvh-var(--header-height)-49px)] min-h-[34rem] items-center justify-center px-8">
        {wide && <FigurePanel />}
      </div>
    </aside>
  );
}
