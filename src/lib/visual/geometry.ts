import type { MethodId } from "../content/ids";
import type { SubjectId, TargetId, ViewId } from "./registry";

/** The stage is 640 × 640 units. The camera pans and scales the scene. */
export const STAGE = 640;
export type Camera = { x: number; y: number; scale: number };
export type Point = { x: number; y: number };
export type SceneSubject = SubjectId;

export const isIud = (subject: SceneSubject) => subject === "copper-iud" || subject === "hormonal-iud";

const BODY: Camera = { x: 320, y: 316, scale: 1.1 };

export function cameraFor(subject: SceneSubject, view: ViewId, target: TargetId | null): Camera {
  if (view === "object") return isIud(subject) ? { x: 320, y: 268, scale: 3.3 } : { x: 320, y: 320, scale: 1 };
  // The whole-anatomy page stays put, so parts keep their place.
  if (subject === "anatomy") return BODY;
  if (target === "lining") return { x: 320, y: 262, scale: 1.9 };
  if (target === "cervix") return { x: 320, y: 340, scale: 1.6 };
  return BODY;
}

export function project(point: Point, camera: Camera): Point {
  return {
    x: STAGE / 2 + (point.x - camera.x) * camera.scale,
    y: STAGE / 2 + (point.y - camera.y) * camera.scale,
  };
}

/** Where each part is, in scene units, and where its label sits on stage. */
const BODY_SPOTS: Partial<Record<TargetId, { at: Point; label: Point }>> = {
  ovary: { at: { x: 512, y: 270 }, label: { x: 530, y: 396 } },
  tube: { at: { x: 160, y: 128 }, label: { x: 128, y: 46 } },
  uterus: { at: { x: 322, y: 160 }, label: { x: 330, y: 46 } },
  lining: { at: { x: 267, y: 236 }, label: { x: 112, y: 464 } },
  cervix: { at: { x: 321, y: 374 }, label: { x: 516, y: 500 } },
  // The person faces the viewer, so their left is on the right.
  "ovary-left": { at: { x: 512, y: 270 }, label: { x: 540, y: 396 } },
  "ovary-right": { at: { x: 128, y: 270 }, label: { x: 96, y: 362 } },
  "tube-left": { at: { x: 480, y: 128 }, label: { x: 520, y: 46 } },
  "tube-right": { at: { x: 160, y: 128 }, label: { x: 116, y: 46 } },
  vagina: { at: { x: 279, y: 470 }, label: { x: 120, y: 560 } },
};

const OBJECT_SPOTS: Partial<Record<TargetId, { at: Point; label: Point }>> = {
  coil: { at: { x: 326, y: 258 }, label: { x: 522, y: 420 } },
  reservoir: { at: { x: 327, y: 258 }, label: { x: 512, y: 420 } },
  external: { at: { x: 170, y: 380 }, label: { x: 134, y: 566 } },
  internal: { at: { x: 470, y: 360 }, label: { x: 500, y: 566 } },
};

const DEVICE_SPOTS: Partial<Record<MethodId, { at: Point; label: Point }>> = {
  "combined-pill": { at: { x: 382, y: 258 }, label: { x: 520, y: 86 } },
  "mini-pill": { at: { x: 382, y: 258 }, label: { x: 520, y: 86 } },
  patch: { at: { x: 330, y: 350 }, label: { x: 530, y: 560 } },
  ring: { at: { x: 479, y: 260 }, label: { x: 550, y: 100 } },
  shot: { at: { x: 470, y: 290 }, label: { x: 526, y: 566 } },
  implant: { at: { x: 360, y: 322 }, label: { x: 500, y: 130 } },
  emergency: { at: { x: 275, y: 345 }, label: { x: 130, y: 560 } },
};

export function spotFor(subject: SceneSubject, target: TargetId, view: ViewId): { at: Point; label: Point } | null {
  if (view !== "object") return BODY_SPOTS[target] ?? null;
  if (target === "device") return subject === "anatomy" ? null : (DEVICE_SPOTS[subject] ?? null);
  return OBJECT_SPOTS[target] ?? null;
}
