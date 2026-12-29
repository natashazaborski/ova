import type { MethodId } from "../content/ids";
import { findPart, has3d, type CameraPose } from "../viewer/manifest";
import { defaultView, findExtra, findTarget, VISUALS, type SectionId, type SubjectId, type TargetId, type TopicId, type ViewId } from "./registry";

/** Everything needed to redraw a scene. Plain data: no DOM, no renderer. */
export type VisualState = {
  methodId: SubjectId;
  sceneId: string;
  mode: "2d" | "3d";
  view: ViewId;
  targetId: TargetId | null;
  sectionId: SectionId | null;
  topic: TopicId | null;
  /** Something was asked for that has no drawing. Show the still and the text. */
  missing: boolean;
  /**
   * The last request to move the 3D camera. Nothing else may move it, so
   * choosing a part or switching method leaves the reader's angle alone.
   */
  camera: { to: "start" | "part" | "front" | "angled" | "back" | "pose" | "stay"; count: number; /** Set when an earlier angle is being put back. */ pose?: CameraPose };
};

export type VisualAction =
  | { type: "focus"; targetId: string; camera?: boolean }
  | { type: "topic"; topic: TopicId }
  | { type: "view"; view: ViewId }
  | { type: "method"; methodId: MethodId }
  | { type: "mode"; mode: "2d" | "3d" }
  | { type: "camera"; to: "front" | "angled" | "back" }
  | { type: "reset" }
  /** Puts back an earlier state, such as the one before an Ask Ova answer. */
  | { type: "restore"; state: VisualState; pose?: CameraPose };

export function restingState(methodId: SubjectId): VisualState {
  return {
    methodId,
    sceneId: VISUALS[methodId].sceneId,
    mode: "2d",
    view: defaultView(methodId),
    targetId: null,
    sectionId: null,
    topic: null,
    missing: false,
    camera: { to: "start", count: 0 },
  };
}

/** A clean state for a subject that carries over the mode and camera. */
const rest = (state: VisualState, methodId = state.methodId): VisualState => ({ ...restingState(methodId), mode: state.mode, camera: state.camera });
const moveCamera = (state: VisualState, to: VisualState["camera"]["to"]) => ({ to, count: state.camera.count + 1 });
const in3d = (state: VisualState, methodId = state.methodId) => state.mode === "3d" && has3d(methodId);

function focus(state: VisualState, methodId: SubjectId, targetId: string | undefined, topic: TopicId | null): VisualState {
  const solid = in3d(state, methodId);
  const target = findTarget(methodId, targetId) ?? (solid || methodId === "anatomy" ? findExtra(methodId, targetId) : null);
  const part = solid ? findPart(methodId, targetId) : null;
  if (!target || (solid && !part)) return { ...rest(state, methodId), view: solid ? state.view : defaultView(methodId), topic, missing: true };
  // In 3D, stay in the current view whenever the part can be seen there.
  const view = part?.views.includes(state.view) && methodId === state.methodId ? state.view : target.view;
  return { ...rest(state, methodId), view, targetId: target.id, sectionId: target.section, topic };
}

/** Which comparison topic a target belongs to, if any. */
function topicOf(methodId: SubjectId, targetId: string): TopicId | null {
  const { topics } = VISUALS[methodId];
  return topics.device === targetId ? "device" : topics.cycle === targetId ? "cycle" : null;
}

function switchMethod(state: VisualState, methodId: MethodId): VisualState {
  const next = rest(state, methodId);
  if (in3d(state) && in3d(state, methodId)) {
    // Same angle, same view. Keep a part only if the new device has it too,
    // so a copper label can never end up on the hormonal device.
    const part = findPart(methodId, state.targetId);
    if (!part) return { ...next, view: state.view, topic: state.topic };
    return { ...next, view: state.view, targetId: state.targetId, sectionId: state.sectionId, topic: state.topic };
  }
  // In 2D, hold the point of comparison: same topic first, then same part.
  if (state.topic) return focus(state, methodId, VISUALS[methodId].topics[state.topic], state.topic);
  if (state.targetId && findTarget(methodId, state.targetId)) return focus(state, methodId, state.targetId, null);
  return VISUALS[methodId].views[state.view] ? { ...next, view: state.view } : next;
}

function switchMode(state: VisualState, mode: "2d" | "3d"): VisualState {
  if (mode === state.mode) return state;
  if (mode === "3d") return has3d(state.methodId) ? { ...state, mode, missing: false } : { ...state, missing: true };
  // Parts that exist only in 3D have no drawing to return to.
  const drawn = !state.targetId || state.methodId === "anatomy" || findTarget(state.methodId, state.targetId);
  const flat = { ...state, mode, missing: false };
  if (!drawn) return { ...rest(flat), view: state.view, topic: state.topic };
  // The drawings show each part in one view only.
  const target = findTarget(state.methodId, state.targetId);
  return target ? { ...flat, view: target.view } : flat;
}

/** Text buttons, hotspots, meshes, the comparison and later Ask Ova all come here. */
export function visualReducer(state: VisualState, action: VisualAction): VisualState {
  switch (action.type) {
    case "focus": {
      const next = focus(state, state.methodId, action.targetId, topicOf(state.methodId, action.targetId));
      return action.camera && !next.missing ? { ...next, camera: moveCamera(state, "part") } : next;
    }
    case "topic":
      return focus(state, state.methodId, VISUALS[state.methodId].topics[action.topic], action.topic);
    case "view": {
      if (!VISUALS[state.methodId].views[action.view]) return state;
      const next = { ...rest(state), view: action.view };
      // A part that is visible in both views stays chosen in 3D.
      const part = in3d(state) ? findPart(state.methodId, state.targetId) : null;
      return part?.views.includes(action.view) ? { ...next, targetId: state.targetId, sectionId: state.sectionId, topic: state.topic } : next;
    }
    case "method":
      return action.methodId === state.methodId ? state : switchMethod(state, action.methodId);
    case "mode":
      return switchMode(state, action.mode);
    case "camera":
      return { ...state, camera: moveCamera(state, action.to) };
    case "restore":
      return { ...action.state, camera: { to: action.pose ? "pose" : "stay", pose: action.pose, count: state.camera.count + 1 } };
    case "reset":
      return in3d(state) ? { ...rest(state), view: state.view, camera: moveCamera(state, "start") } : rest(state);
  }
}

export function initialComparison(a: MethodId, b: MethodId, topic: unknown, show: unknown, mode?: unknown): VisualState {
  const methodId = show === b ? b : a;
  const wanted: TopicId = topic === "cycle" ? "cycle" : "device";
  const start = mode === "3d" ? switchMode(restingState(methodId), "3d") : restingState(methodId);
  return topic === "none" ? start : visualReducer({ ...start, missing: false }, { type: "topic", topic: wanted });
}
