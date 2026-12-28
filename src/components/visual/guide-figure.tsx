"use client";

import { ExplainerFigure } from "../explainer/explainer-figure";
import { Icon } from "../icons";
import { FigurePanel } from "./figure-panel";
import { scrollBehavior, useWide } from "./use-wide";
import { useVisual } from "./visual-context";

const NARROW_ID = "guide-figure";

/** Scrolls to a sentence, opening the section it sits in. */
function findPassage(id: string) {
  const element = document.querySelector<HTMLElement>(`[data-passage="${id}"]`);
  const closed = element?.closest("details");
  if (closed) closed.open = true;
  element?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
  element?.focus({ preventScroll: true });
}

/** One frame for every way of seeing the method: moving, solid or still. */
function GuideFigure({ narrow = false }: { narrow?: boolean }) {
  const { title, isDraft, can3d, player, figure, setFigure, state, dispatch, openAt } = useVisual();
  // On small screens a figure opened from the text takes over from this one.
  const kind = !player ? "still" : narrow && openAt ? "motion" : figure;
  const now = kind === "motion" ? "motion" : can3d && state.mode === "3d" ? "3d" : "2d";

  const choose = (next: "motion" | "3d" | "2d") => {
    if (next === "motion") return setFigure("motion");
    player?.clock.pause();
    dispatch({ type: "mode", mode: next });
    if (kind === "motion" && player) {
      // Carry on from the part the animation was explaining.
      const step = player.explainer.steps.findLast((s) => player.clock.time >= s.start);
      const target = step && player.explainer.target3d[step.id];
      if (target) dispatch({ type: "focus", targetId: target });
    }
    setFigure("still");
  };
  const tabs = [...(player ? [["motion", "Animation"] as const] : []), ...(can3d ? [["3d", "3D model"] as const] : []), ["2d", "2D diagram"] as const];

  return (
    <div className="flex w-full flex-col items-center">
      <div role="group" aria-label="Picture type" className="mb-3 inline-flex max-w-full rounded-full bg-primary/8 p-[3px]">
        {tabs.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={now === id} onClick={() => choose(id)} className={`min-h-[44px] rounded-full px-[min(18px,3.6vw)] text-[min(0.9375rem,4vw)] font-semibold whitespace-nowrap transition-colors ${now === id ? "bg-surface text-primary shadow-panel" : "text-ink-soft hover:text-primary"}`}>
            {name}
          </button>
        ))}
      </div>
      {kind === "motion" && player ? <ExplainerFigure player={player} title={title} isDraft={isDraft} onFind={findPassage} width={narrow ? "max-w-[38rem]" : "max-w-[max(18rem,calc((100dvh-29rem)*1.3333))]"} /> : <FigurePanel inline={narrow} />}
    </div>
  );
}

/** Beside the text on wide screens. */
export function GuideStage() {
  const wide = useWide();
  return (
    <aside aria-label="How it works, illustrated" className="hidden bg-stage lg:block">
      <div className="sticky top-[calc(var(--header-height)+49px)] flex h-[calc(100dvh-var(--header-height)-49px)] min-h-[34rem] flex-col overflow-y-auto px-[clamp(20px,2.4vw,40px)] py-4 [scrollbar-width:thin]">
        <div className="my-auto">{wide && <GuideFigure />}</div>
      </div>
    </aside>
  );
}

/** Directly under the first view on phones and tablets. */
export function NarrowFigure() {
  const wide = useWide();
  if (wide) return null;
  return (
    <figure id={NARROW_ID} aria-label="How it works, illustrated" className="-mx-[16px] mb-8 bg-stage px-[16px] py-4 md:-mx-[24px] md:px-[24px] lg:hidden">
      <GuideFigure narrow />
    </figure>
  );
}

/** Starts the explanation from anywhere in the guide. */
export function PlayExplanation() {
  const { player, setFigure, setOpenAt } = useVisual();
  const wide = useWide();
  if (!player) return null;
  return (
    <button
      type="button"
      onClick={() => {
        setOpenAt(null);
        setFigure("motion");
        if (!wide) document.getElementById(NARROW_ID)?.scrollIntoView({ block: "start", behavior: scrollBehavior() });
        // With reduced motion, the figure opens on its first step instead.
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) player.act({ type: "step", to: player.explainer.steps[0].id });
        else window.setTimeout(player.clock.play, wide ? 0 : 450);
      }}
      className="link-action"
    >
      <Icon name="play" /> Watch how it works
    </button>
  );
}
