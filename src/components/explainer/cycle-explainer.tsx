"use client";

import { useRef } from "react";
import type { PageAction } from "@/lib/ask/types";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { useAskFigure } from "../ask/ask-here";
import { ExplainerFigure } from "./explainer-figure";
import { motionScene, orderPlayer, useClockState, useExplainer, type ExplainerPlayer } from "./use-explainer";

/** The example cycle. It asks for no dates and predicts nothing. */
export function CycleExplainer({ explainers, isDraft }: { explainers: ExplainerContent[]; isDraft: boolean }) {
  const player = useExplainer(explainers);
  return player && <Figure player={player} isDraft={isDraft} />;
}

function Figure({ player, isDraft }: { player: ExplainerPlayer; isDraft: boolean }) {
  const { step } = useClockState(player);
  const box = useRef<HTMLElement>(null);
  const cue = (action: PageAction, play: boolean) => {
    if (action.type === "figure" && action.stepId) player.cue(player.explainer.id, action.stepId, play);
  };
  useAskFigure({
    key: "cycle",
    element: () => box.current,
    fit: (action) => (action.type === "figure" && action.methodId === "cycle" && action.stepId ? "now" : null),
    show: (action) => cue(action, false),
    play: (action) => cue(action, true),
    mark: () => String(step),
    save: player.save,
    scene: () => motionScene("cycle", player),
    order: (order) => orderPlayer(player, order),
  });
  return (
    <figure ref={box} aria-label="An example cycle" className="rounded-card bg-stage p-3 sm:p-5">
      <ExplainerFigure player={player} title="An example cycle" isDraft={isDraft} deeper="hormones" width="mx-auto lg:max-w-[max(22rem,calc((100dvh-25rem)*1.3333))]" />
    </figure>
  );
}
