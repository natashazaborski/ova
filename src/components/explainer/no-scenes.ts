import type { SceneId } from "@/lib/explainer/steps";
import type { Scene } from "./kit";

/** What production gets until the animations have been clinically reviewed. */
export const SCENES: Partial<Record<SceneId, () => Promise<Scene>>> = {};
