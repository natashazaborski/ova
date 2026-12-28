"use client";

import { createContext, useContext, useReducer, useState, type Dispatch, type ReactNode } from "react";
import type { MethodId } from "@/lib/content/ids";
import type { ExplainerContent } from "@/lib/explainer/captions";
import type { ResolvedTarget } from "@/lib/content/passages";
import { has3d } from "@/lib/viewer/manifest";
import { useExplainer, type ExplainerPlayer } from "../explainer/use-explainer";
import { restingState, visualReducer, type VisualAction, type VisualState } from "@/lib/visual/state";

type VisualContextValue = {
  title: string;
  isDraft: boolean;
  /** The models are unreviewed, so they exist only beside draft content. */
  can3d: boolean;
  targets: ResolvedTarget[];
  state: VisualState;
  dispatch: Dispatch<VisualAction>;
  /** On small screens, the button whose figure is open. */
  openAt: string | null;
  setOpenAt: (id: string | null) => void;
  /** The animated explanation, or null when there is none to show. */
  player: ExplainerPlayer | null;
  /** Whether the main figure is the animation or the still and 3D views. */
  figure: "motion" | "still";
  setFigure: (figure: "motion" | "still") => void;
};

const VisualContext = createContext<VisualContextValue | null>(null);

export function VisualProvider({ methodId, title, targets, explainers, isDraft, children }: { methodId: MethodId; title: string; targets: ResolvedTarget[]; explainers: ExplainerContent[]; isDraft: boolean; children: ReactNode }) {
  const [state, dispatch] = useReducer(visualReducer, methodId, restingState);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const player = useExplainer(explainers);
  const [figure, setFigure] = useState<"motion" | "still">("motion");
  return <VisualContext value={{ title, isDraft, can3d: isDraft && has3d(methodId), targets, state, dispatch, openAt, setOpenAt, player, figure, setFigure }}>{children}</VisualContext>;
}

export function useVisual() {
  const value = useContext(VisualContext);
  if (!value) throw new Error("useVisual needs a VisualProvider above it.");
  return value;
}

export function useActivePassage(): string | null {
  const value = useContext(VisualContext);
  return value?.targets.find((t) => t.id === value.state.targetId)?.passageId ?? null;
}
