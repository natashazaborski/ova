import type { CameraPose } from "@/lib/viewer/manifest";
import type { TargetId, ViewId } from "@/lib/visual/registry";

export type CameraCommand = "left" | "right" | "up" | "down" | "in" | "out";
export type ViewerCommands = {
  run: (command: CameraCommand) => void;
  /** Draws one more frame, which also places the labels. */
  refresh: () => void;
  /** Read-only facts for tests. */
  inspect: () => { pose: number[]; meshes: string[] };
};
export type LabelPosition = { id: TargetId; x: number; y: number };
/** The reader's last angle in each view. In memory only. */
export type PoseMemory = Partial<Record<ViewId, CameraPose>>;
