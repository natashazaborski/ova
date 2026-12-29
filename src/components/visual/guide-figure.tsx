"use client";

import { useRef } from "react";
import { findPart } from "@/lib/viewer/manifest";
import type { MethodId } from "@/lib/content/ids";
import type { PageAction } from "@/lib/ask/types";
import { useAskFigure } from "../ask/ask-here";
import { orderState, saveState, sceneOf } from "../ask/figure-scene";
import { useAsk } from "../ask/ask-provider";
import { stepAt } from "@/lib/explainer/steps";
import { ExplainerFigure } from "../explainer/explainer-figure";
import { Icon } from "../icons";
import { Segmented } from "../segmented";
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
  const { title, isDraft, can3d, player, figure, setFigure, state, dispatch, openAt, setOpenAt } = useVisual();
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
  // Ask Ova uses the picture that is open. Changing its type needs a click.
  const { note } = useAsk();
  const box = useRef<HTMLDivElement>(null);
  const mine = (action: PageAction) => (action.type === "figure" && action.methodId === state.methodId ? action : null);
  const version = (action: Extract<PageAction, { type: "figure" }>) => (action.anyVersion && player?.explainer.steps.some((s) => s.id === action.stepId) ? player.explainer.id : action.explainerId);
  const cue = (action: PageAction, play: boolean) => {
    const to = mine(action), id = to && version(to);
    if (!to) return;
    setOpenAt(null);
    if (id && to.stepId && player && (play || now === "motion" || !to.targetId)) {
      setFigure("motion");
      player.cue(id, to.stepId, play);
      return;
    }
    if (!to.targetId) return;
    player?.clock.pause();
    if (now === "motion") dispatch({ type: "mode", mode: "2d" });
    dispatch({ type: "focus", targetId: to.targetId });
    setFigure("still");
  };
  useAskFigure({
    key: `guide:${state.methodId}`,
    element: () => box.current,
    fit: (action) => {
      const to = mine(action);
      if (!to || (!to.targetId && !(to.stepId && player))) return null;
      if (now === "motion") return to.stepId && version(to) ? "now" : "switch";
      if (now === "2d") return to.targetId ? "now" : "switch";
      return to.targetId && findPart(state.methodId, to.targetId)?.views.includes(state.view) ? "now" : "switch";
    },
    show: (action) => cue(action, false),
    play: player ? (action) => cue(action, true) : undefined,
    solid: (action) => {
      const part = can3d && now !== "3d" ? mine(action)?.solid : null;
      if (!part) return null;
      return () => {
        player?.clock.pause();
        dispatch({ type: "mode", mode: "3d" });
        dispatch({ type: "focus", targetId: part, camera: true });
        setFigure("still");
      };
    },
    scene: () => {
      const still = sceneOf(`guide:${state.methodId}`, state, can3d);
      if (now !== "motion" || !player) return still;
      const { steps, target3d } = player.explainer;
      const index = stepAt(steps, player.clock.time);
      const id = target3d[steps[index].id];
      const part = still.solidParts.find((p) => p.id === id) ?? null;
      return { ...still, kind: "motion", part, step: { name: steps[index].name, index, count: steps.length } };
    },
    order: (order) => {
      if (order.do === "step") return void player?.act({ type: "step", to: order.by === 1 ? "next" : "previous" });
      if (order.do === "replay") {
        if (player) player.cue(player.explainer.id, player.explainer.steps[stepAt(player.explainer.steps, player.clock.time)].id, true);
        return;
      }
      player?.clock.pause();
      orderState(dispatch, order);
      setFigure("still");
    },
    mark: () => `${now}|${now === "motion" && player ? `${player.explainer.id}|${player.explainer.steps.findLast((s) => player.clock.time >= s.start)?.id}` : `${state.view}|${state.targetId}`}`,
    save: () => {
      const back = player?.save();
      const still = saveState(dispatch, state, state.methodId);
      return () => {
        back?.();
        still();
        setFigure(figure);
      };
    },
  });
  const own = player && { ...player, select: (id: string) => (note({ methodId: state.methodId as MethodId, variant: id }), player.select(id)) };
  const tabs = [...(player ? [["motion", "Animation"] as const] : []), ...(can3d ? [["3d", "3D model"] as const] : []), ["2d", "2D diagram"] as const];

  return (
    <div ref={box} className="flex w-full flex-col items-center">
      <Segmented label="Picture type" options={tabs} value={now} onChange={choose} className="mb-3 max-w-[24rem]" />
      {kind === "motion" && own ? <ExplainerFigure player={own} title={title} isDraft={isDraft} onFind={findPassage} width={narrow ? "max-w-[38rem]" : "max-w-[max(18rem,calc((100dvh-28rem)*1.3333))]"} /> : <FigurePanel inline={narrow} />}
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
