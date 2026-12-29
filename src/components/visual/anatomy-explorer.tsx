"use client";

import Link from "next/link";
import { useReducer, useRef } from "react";
import { VISUALS, type TargetId, type ViewId } from "@/lib/visual/registry";
import { findPart } from "@/lib/viewer/manifest";
import { restingState, visualReducer } from "@/lib/visual/state";
import { AskAbout, useAskFigure } from "../ask/ask-here";
import { orderState, saveState, sceneOf } from "../ask/figure-scene";
import { ModelViewer, ModeSwitch } from "../viewer/model-viewer";
import { illustrationNote, ViewSwitch } from "./figure-panel";
import { Stage } from "./stage";

export type RelatedGuide = { href: string; title: string };

const { extras: PARTS = [], views: VIEWS } = VISUALS.anatomy;
const drawn = PARTS.map((p) => ({ id: p.id, name: p.name.replace("fallopian tube", "tube"), view: "body" as const }));

/** The general model: every part named, selectable and listed as text. */
export function AnatomyExplorer({ definitions, guides, isDraft }: { definitions: Partial<Record<TargetId, string>>; guides: RelatedGuide[]; isDraft: boolean }) {
  const [state, dispatch] = useReducer(visualReducer, "anatomy", restingState);
  const solid = isDraft && state.mode === "3d";
  const current = PARTS.find((p) => p.id === state.targetId);
  const box = useRef<HTMLDivElement>(null);
  useAskFigure({
    key: "anatomy",
    element: () => box.current,
    fit: (action) => (action.type === "part" && PARTS.some((p) => p.id === action.targetId) ? (!solid || findPart("anatomy", action.targetId)?.views.includes(state.view) ? "now" : "switch") : null),
    show: (action) => action.type === "part" && dispatch({ type: "focus", targetId: action.targetId }),
    mark: () => `${state.mode}|${state.view}|${state.targetId}`,
    save: () => saveState(dispatch, state, "anatomy"),
    scene: () => sceneOf("anatomy", state, isDraft),
    order: (order) => orderState(dispatch, order),
  });
  const toggle = (id: TargetId) => dispatch(state.targetId === id ? { type: "view", view: state.view } : { type: "focus", targetId: id });

  const drawing = (
    <Stage
      subject="anatomy"
      view={state.view}
      targetId={state.targetId}
      targets={drawn}
      onSelect={toggle}
      label={`Front view of the uterus, ovaries, fallopian tubes, cervix and vagina${current ? `, ${current.name} highlighted` : ""}. Illustration.`}
    />
  );

  return (
    <div className="grid items-center gap-x-14 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div ref={box} className="mx-auto w-[min(100%,max(20rem,calc(100dvh-13rem)))]">
        {solid ? <ModelViewer state={state} dispatch={dispatch} title="Reproductive anatomy" memoryKey="anatomy" drawing={drawing} /> : drawing}
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
          {isDraft && <ModeSwitch state={state} dispatch={dispatch} />}
          {solid && <ViewSwitch views={Object.entries(VIEWS)} view={state.view} onChange={(view) => dispatch({ type: "view", view: view as ViewId })} />}
          {solid && (
            <span className="flex gap-x-4">
              <button type="button" onClick={() => dispatch({ type: "camera", to: "front" })} className="link-action text-[0.9375rem]">
                Front
              </button>
              <button type="button" onClick={() => dispatch({ type: "camera", to: "angled" })} className="link-action text-[0.9375rem]">
                Angled
              </button>
            </span>
          )}
          {(solid || state.targetId) && (
            <button type="button" onClick={() => dispatch({ type: "reset" })} className="link-action text-[0.9375rem]">
              Reset
            </button>
          )}
        </div>
      </div>
      <div>
        <ul aria-label="Parts" className="flex flex-wrap gap-x-6 lg:block">
          {PARTS.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                aria-pressed={state.targetId === p.id}
                aria-label={`Find ${p.name.toLowerCase()} on the ${solid ? "model" : "drawing"}`}
                onClick={() => toggle(p.id)}
                className={`min-h-[44px] text-left font-display text-[min(1.5rem,7vw)] leading-[1.1] transition-colors lg:text-[1.875rem] ${state.targetId === p.id ? "text-action underline decoration-2 underline-offset-8" : state.targetId ? "text-ink-soft" : "text-primary hover:text-action"}`}
              >
                {p.name}
              </button>
            </li>
          ))}
        </ul>
        <div aria-live="polite" className="mt-3 min-h-[4.5rem] max-w-[28rem]">
          {current && definitions[current.id] && <p>{definitions[current.id]}</p>}
          {current && <AskAbout slotId="anatomy-parts" phrase={current.name} />}
          <p className="text-sm text-ink-soft">
            Left and right are the person’s own. {illustrationNote(isDraft, solid ? (state.view === "cutaway" ? "body" : "cutaway") : undefined)}
          </p>
        </div>
        <p className="mt-2 font-semibold text-primary">See a method in place</p>
        <ul className="flex flex-wrap gap-x-6">
          {guides.map((g) => (
            <li key={g.href}>
              <Link href={g.href} className="link-action">
                {g.title}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
