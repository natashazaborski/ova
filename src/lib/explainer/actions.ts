import type { ExplainerClock } from "./clock";
import { stepAt, type ExplainerStep } from "./steps";

/**
 * Everything a figure can be told to do. The buttons use these, and so can
 * Ask Ova later. Requests that do not fit the figure are refused.
 */
export type ExplainerAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "seek"; time: number }
  | { type: "step"; to: string | "next" | "previous" }
  | { type: "replay" }
  | { type: "loop"; on: boolean };

export function runExplainerAction(clock: ExplainerClock, explainer: { steps: ExplainerStep[] }, action: ExplainerAction): boolean {
  switch (action.type) {
    case "play":
      clock.play();
      return true;
    case "pause":
      clock.pause();
      return true;
    case "seek":
      if (!Number.isFinite(action.time)) return false;
      clock.seek(action.time);
      return true;
    case "replay":
      clock.replay();
      return true;
    case "loop":
      clock.setLoop(action.on);
      return true;
    case "step": {
      const now = stepAt(explainer.steps, clock.time);
      const index = action.to === "next" ? now + 1 : action.to === "previous" ? now - 1 : explainer.steps.findIndex((s) => s.id === action.to);
      const step = explainer.steps[index];
      if (!step) return false;
      // Moving: start the step. Still: show the frame that explains it best.
      if (clock.playing) clock.seek(step.start);
      else clock.park(step.still, step.start);
      return true;
    }
  }
}
