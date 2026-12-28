"use client";

import { findExtra, VISUALS, type TargetId, type ViewId } from "@/lib/visual/registry";
import { Icon } from "../icons";
import { ModelViewer, ModeSwitch } from "../viewer/model-viewer";
import { Stage } from "./stage";
import { useVisual } from "./visual-context";
import { scrollBehavior } from "./use-wide";

export function illustrationNote(isDraft: boolean, solid?: ViewId) {
  const review = isDraft ? " Subject to clinical review." : "";
  if (solid === "object") return `Enlarged schematic model, not to scale.${review}`;
  if (solid) return `Schematic model, not to scale.${solid === "body" ? " Cut open, with the cavity widened to show the inside." : ""}${review}`;
  return `Illustrative, not to scale.${review}`;
}

export function ViewSwitch({ views, view, onChange }: { views: [string, string][]; view: string; onChange: (view: string) => void }) {
  if (views.length < 2) return null;
  return (
    <div role="group" aria-label="View" className="inline-flex rounded-full bg-primary/8 p-[3px]">
      {views.map(([id, name]) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => onChange(id)}
          className={`min-h-[44px] rounded-full px-[18px] text-[0.9375rem] font-semibold transition-colors ${view === id ? "bg-surface text-primary shadow-panel" : "text-ink-soft hover:text-primary"}`}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** The figure with its view switch, caption and reset. Used beside the text and inline. */
export function FigurePanel({ inline = false, switcher = false }: { inline?: boolean; switcher?: boolean }) {
  const { title, isDraft, can3d, targets, state, dispatch } = useVisual();
  const visual = VISUALS[state.methodId];
  const solid = can3d && state.mode === "3d";
  const current = targets.find((t) => t.id === state.targetId) ?? null;
  const extra = current ? null : findExtra(state.methodId, state.targetId);
  const chosen = current ?? extra;
  const select = (id: TargetId) => dispatch({ type: "focus", targetId: id });

  const reveal = (element: HTMLElement | null, block: ScrollLogicalPosition) => {
    const details = element?.closest("details");
    if (details) details.open = true;
    element?.scrollIntoView({ block, behavior: scrollBehavior() });
    element?.focus({ preventScroll: true });
  };
  const goToPassage = () => reveal(document.querySelector<HTMLElement>(`[data-passage="${current?.passageId}"]`), "center");
  const goDeeper = () => reveal(document.querySelector<HTMLElement>(`#${state.methodId}-${chosen?.section} details .passage`), "center");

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
      <div className={inline ? "w-full max-w-[30rem]" : "w-[min(100%,calc(100dvh-28rem))] min-w-[17rem]"}>
        {solid ? <ModelViewer state={state} dispatch={dispatch} title={title} memoryKey={state.methodId} drawing={drawing} /> : drawing}
      </div>
      <div className="mt-2 flex min-h-[50px] flex-wrap items-center justify-center gap-x-3 gap-y-2">
        <ViewSwitch views={Object.entries(visual.views)} view={state.view} onChange={(view) => dispatch({ type: "view", view: view as ViewId })} />
        {switcher && can3d && <ModeSwitch state={state} dispatch={dispatch} />}
        {(chosen || solid) && (
          <button type="button" onClick={() => dispatch({ type: "reset" })} className="link-action text-[0.9375rem]">
            {solid ? "Reset view" : "Reset"}
          </button>
        )}
      </div>
      <div aria-live="polite" className={`mt-3 w-full max-w-[30rem] text-center ${inline ? "" : "min-h-[8.5rem]"}`}>
        {state.missing && <p>There is no drawing for that yet. The explanation is in the text.</p>}
        {chosen && (
          <p key={chosen.id} className="stage-caption">
            <span className="block font-semibold text-action">{chosen.name}</span>
            {current?.passage ?? "This guide does not describe this part yet."}
          </p>
        )}
        {chosen && !inline && (
          <span className="flex flex-wrap justify-center gap-x-5">
            {current?.passageId && (
              <button type="button" onClick={goToPassage} className="link-action text-[0.9375rem]">
                Find it in the text <Icon name="arrow" className="size-4" />
              </button>
            )}
            <button type="button" onClick={goDeeper} className="link-action text-[0.9375rem]">
              Go deeper
            </button>
          </span>
        )}
        <p className={`text-sm text-ink-soft ${chosen ? "" : "mt-1"}`}>{illustrationNote(isDraft, solid ? state.view : undefined)}</p>
      </div>
    </div>
  );
}
