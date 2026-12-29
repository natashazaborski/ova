import type { MethodId } from "./ids";
import type { SharedKey } from "./selectors";

/** Shared paragraphs that name this method in Keea's text. */
export const SHARED_FOR: Partial<Record<MethodId, SharedKey[]>> = {
  "combined-pill": ["missedUse", "medicines"],
  patch: ["missedUse", "medicines"],
  ring: ["missedUse", "medicines"],
  shot: ["missedUse", "medicines"],
  "mini-pill": ["missedUse", "medicines"],
  implant: ["medicines"],
  emergency: ["medicines"],
  "hormonal-iud": ["medicines"],
  "copper-iud": ["medicines"],
};
