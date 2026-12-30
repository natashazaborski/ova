"use client";

import { findExtra, VISUALS, type TargetId, type ViewId } from "@/lib/visual/registry";
import { Segmented } from "../segmented";
import { Terms } from "../terms/terms";
import { ModelViewer } from "../viewer/model-viewer";
import { Stage } from "./stage";
import { useVisual } from "./visual-context";

export function illustrationNote(isDraft: boolean, solid?: ViewId) {
  const review = isDraft ? " Subject to clinical review." : "";
  if (solid === "object") return `Enlarged schematic model, not to scale.${review}`;
  if (solid) return `Schematic model, not to scale.${solid === "body" ? " Cut open, with the cavity widened to show the inside." : ""}${review}`;
  return `Illustrative, not to scale.${review}`;
}

export function ViewSwitch({ views, view, onChange }: { views: [string, string][]; view: string; onChange: (view: string) => void }) {
  if (views.length < 2) return null;
  return <Segmented label="View" options={views} value={view} onChange={onChange} className="w-auto!" />;
}

/** The labelled still drawing or the 3D model, with the guide's own sentence for the part chosen. */
export function FigurePanel() {
  const { title, isDraft, can3d, targets, state, dispatch } = useVisual();
  const visual = VISUALS[state.methodId];
  const solid = can3d && state.mode === "3d";
  const current = targets.find((t) => t.id === state.targetId) ?? null;
  const chosen = current ?? findExtra(state.methodId, state.targetId);
  const select = (id: TargetId) => dispatch({ type: "focus", targetId: id });

  const drawing = (
    <Stage
      subject={state.methodId}
      view={state.view}
      targetId={state.targetId}
      targets={targets}
      thinLining={visual.thinLining}
      onSelect={select}
      label={`${title}: ${visual.views[state.view]}${current ? `, ${current.name} highlighted` : ""}. Illustration.`}
    />
  );

  return (
    <div className="flex w-full flex-col items-center">
      <div className="w-full max-w-[27rem]">{solid ? <ModelViewer state={state} dispatch={dispatch} title={title} memoryKey={state.methodId} drawing={drawing} /> : drawing}</div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <ViewSwitch views={Object.entries(visual.views)} view={state.view} onChange={(view) => dispatch({ type: "view", view: view as ViewId })} />
        {(chosen || solid) && (
          <button type="button" onClick={() => dispatch({ type: "reset" })} className="link-action text-[0.9375rem]">
            {solid ? "Reset view" : "Reset"}
          </button>
        )}
      </div>
      <div aria-live="polite" className="mt-2 min-h-[4rem] w-full max-w-[30rem] text-center">
        {state.missing && <p>There is no drawing for that yet. The explanation is in the text.</p>}
        {chosen && (
          <p key={chosen.id} className="stage-caption">
            <span className="block font-semibold text-action">{chosen.name}</span>
            {current?.passage ? <Terms text={current.passage} /> : "This guide does not describe this part yet."}
          </p>
        )}
        <p className="mt-1 text-sm text-ink-soft">{illustrationNote(isDraft, solid ? state.view : undefined)}</p>
      </div>
    </div>
  );
}
