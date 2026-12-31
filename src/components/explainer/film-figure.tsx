"use client";

import { useRef } from "react";
import type { PageAction } from "@/lib/ask/types";
import { useAskFigure } from "../ask/ask-here";
import { ExplainerFigure } from "./explainer-figure";
import { motionScene, orderPlayer, useClockState, type ExplainerPlayer } from "./use-explainer";

/** A film on its own, which Ask Ova can point at and move. */
export function FilmFigure({ player, figureKey, isDraft }: { player: ExplainerPlayer; figureKey: string; isDraft: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const { step } = useClockState(player);
  const { explainer, versions } = player;
  /** The film to use: the one on show if it has the step, then any that does. */
  const version = (action: PageAction) => {
    if (action.type !== "figure" || action.methodId !== explainer.methodId || !action.stepId) return null;
    const has = (e: { steps: { id: string }[] }) => e.steps.some((s) => s.id === action.stepId);
    const named = versions.find((v) => v.id === action.explainerId && has(v));
    return (action.anyVersion && has(explainer) ? explainer : (named ?? (action.anyVersion ? versions.find(has) : null)))?.id ?? null;
  };
  const cue = (action: PageAction, play: boolean) => {
    const id = version(action);
    if (id && action.type === "figure") player.cue(id, action.stepId!, play);
  };
  useAskFigure({
    key: figureKey,
    element: () => box.current,
    fit: (action) => (version(action) ? "now" : null),
    show: (action) => cue(action, false),
    play: (action) => cue(action, true),
    mark: () => `${explainer.id}|${step}`,
    save: player.save,
    scene: () => motionScene(figureKey, player),
    order: (order) => orderPlayer(player, order),
  });
  return (
    <div ref={box}>
      <ExplainerFigure player={player} isDraft={isDraft} />
    </div>
  );
}
