"use client";

import type { ExplainerContent } from "@/lib/explainer/captions";
import { ExplainerFigure } from "./explainer-figure";
import { useExplainer } from "./use-explainer";

/** The example cycle. It asks for no dates and predicts nothing. */
export function CycleExplainer({ explainers, isDraft }: { explainers: ExplainerContent[]; isDraft: boolean }) {
  const player = useExplainer(explainers);
  if (!player) return null;
  return (
    <figure aria-label="An example cycle" className="rounded-card bg-stage p-3 sm:p-5">
      <ExplainerFigure player={player} title="An example cycle" isDraft={isDraft} deeper="hormones" />
    </figure>
  );
}
