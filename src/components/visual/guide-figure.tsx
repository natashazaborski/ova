"use client";

import { useRef, useState } from "react";
import type { PageAction } from "@/lib/ask/types";
import type { MethodId } from "@/lib/content/ids";
import { stepAt } from "@/lib/explainer/steps";
import { findPart } from "@/lib/viewer/manifest";
import { useAskFigure } from "../ask/ask-here";
import { useAsk } from "../ask/ask-provider";
import { orderState, saveState, sceneOf } from "../ask/figure-scene";
import { ExplainerFigure } from "../explainer/explainer-figure";
import { Icon } from "../icons";
import { FigurePanel } from "./figure-panel";
import { scrollBehavior } from "./use-wide";
import { OPEN_SCIENCE } from "./open-science";
import { useVisual } from "./visual-context";

/** Scrolls to a sentence of the full guide, opening the science if it is folded away. */
function findPassage(id: string) {
  const find = () => document.querySelector<HTMLElement>(`[data-passage="${id}"]`);
  if (!find()?.checkVisibility()) document.dispatchEvent(new Event(OPEN_SCIENCE));
  const element = find();
  element?.scrollIntoView({ block: "center", behavior: scrollBehavior() });
  element?.focus({ preventScroll: true });
}

/** The guide's one figure: moving, flat or in 3D, always in the same frame. */
export function GuideFigure() {
  const { title, isDraft, can3d, player, figure, setFigure, state, dispatch } = useVisual();
  const [lit, setLit] = useState<string | null>(null);
  const kind = player ? figure : "still";
  const now = kind === "motion" ? "motion" : can3d && state.mode === "3d" ? "3d" : "2d";

  const choose = (next: "motion" | "3d" | "2d") => {
    setLit(null);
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

  // Ask Ova and the word cards use the picture that is open.
  const { note } = useAsk();
  const box = useRef<HTMLDivElement>(null);
  const mine = (action: PageAction) => (action.type === "figure" && action.methodId === state.methodId ? action : null);
  /** The version to use: the one on show if it has the step, then the one asked for, then any. */
  const version = (action: Extract<PageAction, { type: "figure" }>) => {
    if (!player || !action.stepId) return null;
    const has = (e: { steps: { id: string }[] }) => e.steps.some((s) => s.id === action.stepId);
    if ((action.anyVersion || player.explainer.id === action.explainerId) && has(player.explainer)) return player.explainer.id;
    return (player.versions.find((v) => v.id === action.explainerId && has(v)) ?? (action.anyVersion ? player.versions.find(has) : null))?.id ?? null;
  };
  const cue = (action: PageAction, play: boolean) => {
    const to = mine(action), id = to && version(to);
    if (!to) return;
    if (id && to.stepId && player && (play || now === "motion" || !to.targetId)) {
      setFigure("motion");
      setLit(to.point ?? null);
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
      if (!to || (!to.targetId && !version(to))) return null;
      if (now === "motion") return version(to) ? "now" : "switch";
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
      return { ...still, kind: "motion", part, step: { name: steps[index].name, index, count: steps.length, delivery: player.clock.time > 0 && steps[index].anchor === "delivery" } };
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
        setLit(null);
        setFigure(figure);
      };
    },
  });

  const still = kind === "still" && (
    <div className="px-[12px] pb-4">
      <FigurePanel />
      {player && (
        <div className="mt-2 flex flex-wrap items-center justify-center gap-x-5">
          <button type="button" onClick={() => choose("motion")} className="btn btn-primary">
            <Icon name="back" /> Back to the animation
          </button>
          {can3d && (
            <button type="button" onClick={() => choose(now === "3d" ? "2d" : "3d")} className="link-action">
              {now === "3d" ? "See a flat diagram" : "See the 3D model"}
            </button>
          )}
        </div>
      )}
    </div>
  );
  if (!player)
    return (
      <div ref={box} className="explainer pt-4">
        {still}
      </div>
    );
  const own = { ...player, select: (id: string) => (note({ methodId: state.methodId as MethodId, variant: id }), setLit(null), player.select(id)) };
  const pictures = [{ label: "See a flat diagram", choose: () => choose("2d") }, ...(can3d ? [{ label: "See the 3D model", choose: () => choose("3d") }] : [])];
  return (
    <div ref={box}>
      <ExplainerFigure player={own} title={still ? title : undefined} isDraft={isDraft} pictures={pictures} still={still || undefined} onFind={findPassage} lit={lit} />
    </div>
  );
}

