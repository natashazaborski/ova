"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type Dispatch, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { MethodId } from "@/lib/content/ids";
import type { ExplainerContent } from "@/lib/explainer/captions";
import type { ResolvedTarget } from "@/lib/content/passages";
import { has3d } from "@/lib/viewer/manifest";
import { useExplainer, type ExplainerPlayer } from "../explainer/use-explainer";
import { OPEN_SCIENCE } from "./open-science";
import { restingState, visualReducer, type VisualAction, type VisualState } from "@/lib/visual/state";

type VisualContextValue = {
  title: string;
  isDraft: boolean;
  /** The models are unreviewed, so they exist only beside draft content. */
  can3d: boolean;
  targets: ResolvedTarget[];
  state: VisualState;
  dispatch: Dispatch<VisualAction>;
  /** The animated explanation, or null when there is none to show. */
  player: ExplainerPlayer | null;
  /** Whether the main figure is the animation or the still and 3D views. */
  figure: "motion" | "still";
  setFigure: (figure: "motion" | "still") => void;
  /** The page's one depth switch. */
  science: boolean;
  setScience: (on: boolean) => void;
};

const VisualContext = createContext<VisualContextValue | null>(null);

export function VisualProvider({ methodId, title, targets, explainers, isDraft, children }: { methodId: MethodId; title: string; targets: ResolvedTarget[]; explainers: ExplainerContent[]; isDraft: boolean; children: ReactNode }) {
  const [state, dispatch] = useReducer(visualReducer, methodId, restingState);
  const player = useExplainer(explainers);
  const [figure, setFigure] = useState<"motion" | "still">("motion");
  const [science, setOn] = useState(false);
  const setScience = useCallback((on: boolean) => {
    setOn(on);
    // The picture gains the same depth as the words, and gives it back.
    const other = player?.versions.find((v) => v.level === (on ? "science" : "simple"));
    if (other && player && player.explainer.level !== other.level) player.select(other.id);
  }, [player]);
  useEffect(() => {
    const open = () => flushSync(() => setOn(true));
    document.addEventListener(OPEN_SCIENCE, open);
    return () => document.removeEventListener(OPEN_SCIENCE, open);
  }, []);
  const value = useMemo(() => ({ title, isDraft, can3d: isDraft && has3d(methodId), targets, state, dispatch, player, figure, setFigure, science, setScience }), [title, isDraft, methodId, targets, state, player, figure, science, setScience]);
  return <VisualContext value={value}>{children}</VisualContext>;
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
