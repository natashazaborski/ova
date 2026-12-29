import type { PoseMemory } from "./types";

const poses = new Map<string, PoseMemory>();

/** Camera angles outlive the canvas, so a trip to a guide does not reset them. */
export function poseMemory(key: string): PoseMemory {
  let memory = poses.get(key);
  if (!memory) poses.set(key, (memory = {}));
  return memory;
}

/** Forgets every angle, when a shared device changes hands. */
export const forgetPoses = () => poses.clear();
