import type { VisualAction } from "../visual/state";

/**
 * The public vocabulary for the 3D viewer. Ask Ova can send these later.
 * They are translated into the one existing reducer, which validates them.
 */
export type ViewerAction =
  | { type: "selectPart"; targetId: string }
  | { type: "setMethod"; methodId: "copper-iud" | "hormonal-iud" }
  | { type: "setView"; view: "device" | "context" | "cutaway" | "anatomy" }
  | { type: "focusPart"; targetId: string }
  | { type: "resetView" }
  | { type: "returnToReading" };

export function toVisualAction(action: ViewerAction): VisualAction {
  switch (action.type) {
    case "selectPart":
      return { type: "focus", targetId: action.targetId };
    case "setMethod":
      return { type: "method", methodId: action.methodId };
    case "setView":
      return { type: "view", view: action.view === "device" ? "object" : action.view === "cutaway" ? "cutaway" : "body" };
    case "focusPart":
      return { type: "focus", targetId: action.targetId, camera: true };
    case "resetView":
      return { type: "reset" };
    case "returnToReading":
      return { type: "mode", mode: "2d" };
  }
}
