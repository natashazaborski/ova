import type { MethodId } from "../content/ids";
import type { Criterion } from "../content/plain";
import type { TargetId } from "../visual/registry";

/** Types and helpers for browser code. They carry no draft wording. */
export type Anchor = "delivery" | "act" | "effect";

export type SceneId =
  | "combined-route"
  | "patch-skin-route"
  | "ring-wall-route"
  | "shot-depot"
  | "implant-arm"
  | "science-combined"
  | "science-patch"
  | "science-ring"
  | "science-shot"
  | "science-implant"
  | "mini-norethindrone"
  | "mini-drospirenone"
  | "iud-hormonal-local"
  | "iud-copper-local"
  | "condom-external"
  | "condom-internal"
  | "emergency-levonorgestrel"
  | "emergency-ulipristal"
  | "emergency-copper"
  | "tubal-blocked"
  | "tubal-removed"
  | "cycle-timeline"
  | "compare";

export type ExplainerStep = {
  id: string;
  /** Shared idea used to line two methods up. The cycle has none. */
  anchor: Anchor | null;
  /** On the player's clock, which follows the words. */
  start: number;
  end: number;
  /** The moment that shows this step best when nothing is moving. */
  still: number;
  /** The stretch of the drawing's own time shown during this step. */
  from: number;
  to: number;
};

/** What a comparison draws in one beat. Keys only, so no wording is here. */
export type PairPicture = Criterion | "delivery-a" | "delivery-b" | "recap";
export type PairSpec = { a: MethodId; b: MethodId; beats: { picture: PairPicture; a: string; b: string }[] };

export type Explainer = {
  id: string;
  methodId: MethodId | "cycle";
  /** Set when a guide offers more than one version. */
  variant: string | null;
  /** The science version shows signals. The simple one does not. */
  level: "simple" | "science";
  sceneId: SceneId;
  duration: number;
  steps: ExplainerStep[];
  /** Part to show when someone opens the 3D model from here. IUDs only. */
  target3d: Partial<Record<string, TargetId>>;
  /** Plain statement of what the picture leaves out. */
  note: string;
  review: "draft";
  pair?: PairSpec;
};

/** The last picture holds this long, so its caption can be read. */
export const REST = 1.8;
/** Then it fades to an empty board, and the first picture fades in. */
export const DISSOLVE = 1;
/** The first picture is on its way in, so its words belong with it. */
export const isOpening = (time: number, duration: number) => time >= duration + REST + DISSOLVE / 2;

export function stepAt(steps: ExplainerStep[], time: number): number {
  if (isOpening(time, steps[steps.length - 1].end)) return 0;
  const index = steps.findIndex((s) => time < s.end);
  // The rest after the end still belongs to the last step.
  return index === -1 ? steps.length - 1 : index;
}

/** The step in another explanation that covers the same idea. */
export function matchingStep<S extends ExplainerStep>(explainer: { steps: S[] }, anchor: Anchor): S {
  return explainer.steps.find((s) => s.anchor === anchor) ?? explainer.steps[0];
}

/** Player time to the drawing's own time. The picture is fitted to the words. */
export function sceneTime(steps: ExplainerStep[], time: number): number {
  const step = steps[steps.findIndex((s) => time < s.end)] ?? steps[steps.length - 1];
  const k = Math.min(1, Math.max(0, (time - step.start) / (step.end - step.start)));
  return step.from + (step.to - step.from) * k;
}

/** An easy speaking pace, with a breath after each thought. */
const WORDS_PER_SECOND = 2.5;
const BREATH = 1.3;
const SHORTEST = 5;
export const secondsFor = (words: string) => Math.max(SHORTEST, words.trim().split(/\s+/).length / WORDS_PER_SECOND + BREATH);

export type Cue = { step: string; start: number; end: number };

/** Lays steps out by a recording's cues, or by reading pace when there is none. */
export function fitToWords<S extends ExplainerStep>(steps: S[], words: string[], cues: Cue[] | null): S[] {
  let at = 0;
  return steps.map((step, i) => {
    const length = cues ? cues[i].end - at : secondsFor(words[i]);
    const share = (step.still - step.from) / (step.to - step.from);
    const timed = { ...step, start: at, end: at + length, still: at + length * Math.min(0.97, share) };
    at += length;
    return timed;
  });
}
