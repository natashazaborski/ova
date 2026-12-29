"use client";

import type { Dispatch } from "react";
import type { FigureOrder, SceneInfo } from "@/lib/ask/commands";
import { findPart, has3d, SCENES } from "@/lib/viewer/manifest";
import { VISUALS } from "@/lib/visual/registry";
import type { VisualAction, VisualState } from "@/lib/visual/state";
import { poseMemory } from "../viewer/memory";

const partsOf = (state: VisualState) => {
  const { targets, extras = [] } = VISUALS[state.methodId];
  return [...targets.map((t) => ({ ...t, told: true })), // Ask Ova answers about every part of the general model, so those are questions.
    ...extras.map((t) => ({ ...t, told: state.methodId === "anatomy" }))].filter((p, i, all) => all.findIndex((o) => o.id === p.id) === i);
};

/** Describes the drawing or the 3D model as it stands. */
export function sceneOf(figure: string, state: VisualState, can3d: boolean): SceneInfo {
  const solid = can3d && state.mode === "3d";
  const all = partsOf(state);
  const parts = all
    .filter((p) => !solid || findPart(state.methodId, p.id))
    // Parts that exist only in 3D cannot be shown on a method's flat drawing.
    .filter((p) => solid || p.told || state.methodId === "anatomy")
    .map(({ id, name, view, told }) => ({ id, name, told, here: solid ? findPart(state.methodId, id)!.views.includes(state.view) : state.methodId === "anatomy" || view === state.view }));
  const part = all.find((p) => p.id === state.targetId);
  return {
    figure,
    kind: solid ? "3d" : "2d",
    view: state.view,
    part: part ? { id: part.id, name: part.name } : null,
    parts,
    step: null,
    can3d: can3d && has3d(state.methodId),
    solidParts: can3d && has3d(state.methodId) ? all.filter((p) => p.id in SCENES[state.methodId as "anatomy"].parts).map(({ id, name }) => ({ id, name })) : [],
  };
}

/** Passes an order to the one reducer that every button already uses. */
export function orderState(dispatch: Dispatch<VisualAction>, order: FigureOrder) {
  if (order.do === "select") dispatch({ type: "focus", targetId: order.targetId });
  if (order.do === "focus") dispatch({ type: "focus", targetId: order.targetId, camera: true });
  if (order.do === "turn") dispatch({ type: "camera", to: order.to });
  if (order.do === "reset") dispatch({ type: "reset" });
  if (order.do === "flat") dispatch({ type: "mode", mode: "2d" });
  if (order.do === "solid") {
    dispatch({ type: "mode", mode: "3d" });
    if (order.targetId) dispatch({ type: "focus", targetId: order.targetId, camera: true });
  }
}

/** Takes a copy that can be put back, camera angle included. */
export function saveState(dispatch: Dispatch<VisualAction>, state: VisualState, memoryKey: string) {
  const pose = state.mode === "3d" ? structuredClone(poseMemory(memoryKey)[state.view]) : undefined;
  return () => dispatch({ type: "restore", state, pose });
}
