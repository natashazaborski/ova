import type { MethodId } from "../content/ids";
import type { TargetId } from "../visual/registry";

/** Types and helpers for browser code. They carry no draft wording. */
export type Anchor = "delivery" | "act" | "effect";
export const ANCHORS: [Anchor, string][] = [
  ["delivery", "Delivery"],
  ["act", "Where it acts"],
  ["effect", "Effect"],
];

export type SceneId =
  | "combined-route"
  | "patch-skin-route"
  | "ring-wall-route"
  | "mini-norethindrone"
  | "mini-drospirenone"
  | "shot-depot"
  | "implant-arm"
  | "iud-hormonal-local"
  | "iud-copper-local"
  | "condom-external"
  | "condom-internal"
  | "emergency-levonorgestrel"
  | "emergency-ulipristal"
  | "emergency-copper"
  | "tubal-blocked"
  | "tubal-removed"
  | "cycle-timeline";

export type ExplainerStep = {
  id: string;
  /** Shared idea used to line two methods up. The cycle has none. */
  anchor: Anchor | null;
  start: number;
  end: number;
  /** The moment that shows this step best when nothing is moving. */
  still: number;
};

export type Explainer = {
  id: string;
  methodId: MethodId | "cycle";
  /** Set when a guide offers more than one version. */
  variant: string | null;
  sceneId: SceneId;
  duration: number;
  steps: ExplainerStep[];
  /** Part to show when someone opens the 3D model from here. IUDs only. */
  target3d: Partial<Record<string, TargetId>>;
  /** Plain statement of what the picture leaves out. */
  note: string;
  review: "draft";
};

export function stepAt(steps: ExplainerStep[], time: number): number {
  const index = steps.findIndex((s) => time < s.end);
  // The dissolve after the end still belongs to the last step.
  return index === -1 ? steps.length - 1 : index;
}

/** The step in another explanation that covers the same idea. */
export function matchingStep<S extends ExplainerStep>(explainer: { steps: S[] }, anchor: Anchor): S {
  return explainer.steps.find((s) => s.anchor === anchor) ?? explainer.steps[0];
}
