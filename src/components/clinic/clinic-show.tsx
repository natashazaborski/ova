"use client";

import { useMemo, useReducer, useState } from "react";
import type { Effects } from "@/lib/content/effectiveness";
import type { MethodId } from "@/lib/content/ids";
import { resolveTargets } from "@/lib/content/passages";
import type { Library } from "@/lib/content/schema";
import { getMethod } from "@/lib/content/selectors";
import { stripBullet } from "@/lib/content/text";
import type { PlainGuides } from "@/lib/handoff/take-home";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { matchingStep, stepAt } from "@/lib/explainer/steps";
import { has3d } from "@/lib/viewer/manifest";
import { findExtra, VISUALS, type ViewId } from "@/lib/visual/registry";
import { restingState, visualReducer } from "@/lib/visual/state";
import { Effectiveness } from "../effectiveness";
import { ExplainerFigure } from "../explainer/explainer-figure";
import { useClockState, useExplainer, type ExplainerPlayer } from "../explainer/use-explainer";
import { Inline } from "../rich-text";
import { Segmented } from "../segmented";
import { ModelViewer } from "../viewer/model-viewer";
import { illustrationNote, ViewSwitch } from "../visual/figure-panel";
import { Stage } from "../visual/stage";

/**
 * One figure for the visit. The method shown is held in a single place, so
 * the picture, the caption and the switch can never name different methods.
 */
export function useStage(library: Library, explainers: ExplainerContent[], ids: MethodId[], isDraft: boolean) {
  const sides = useMemo(
    () => ids.map((id) => {
      const method = getMethod(library, id)!;
      return { id, title: method.displayDraft.title, method, targets: resolveTargets(method), versions: explainers.filter((e) => e.methodId === id) };
    }),
    [library, explainers, ids],
  );
  const all = useMemo(() => sides.flatMap((s) => s.versions), [sides]);
  const player = useExplainer(all);
  const [state, dispatch] = useReducer(visualReducer, ids[0], restingState);
  const [picture, setPicture] = useState<"motion" | "still">("motion");
  const [open, setOpen] = useState<Record<string, string>>({});
  const shown = sides.find((s) => s.id === state.methodId) ?? sides[0];
  const can3d = isDraft && has3d(shown.id);
  const kind = shown.versions.length > 0 && picture === "motion" && player ? "motion" : can3d && state.mode === "3d" ? "3d" : "2d";

  const showMethod = (id: MethodId) => {
    const next = sides.find((s) => s.id === id);
    if (!next || id === shown.id) return;
    dispatch({ type: "method", methodId: id });
    // Same idea in the other method, not the same moment.
    const step = player && player.clock.time > 0 ? player.explainer.steps[stepAt(player.explainer.steps, player.clock.time)].anchor : null;
    const version = open[id] ?? next.versions[0]?.id;
    if (version) player?.select(version, step ?? undefined);
  };
  const showVersion = (id: string) => {
    setOpen((o) => ({ ...o, [shown.id]: id }));
    player?.select(id);
  };
  const showPicture = (next: "motion" | "3d" | "2d") => {
    player?.clock.pause();
    if (next === "motion") return setPicture("motion");
    dispatch({ type: "mode", mode: next });
    if (kind === "motion" && player) {
      const step = player.explainer.steps[stepAt(player.explainer.steps, player.clock.time)];
      const target = player.clock.time > 0 ? player.explainer.target3d[step.id] : null;
      if (target) dispatch({ type: "focus", targetId: target });
    }
    setPicture("still");
  };
  return { sides, shown, player, state, dispatch, kind, can3d, open, showMethod, showVersion, showPicture } as const;
}
export type ClinicStage = ReturnType<typeof useStage>;

export function ClinicShow({ stage, plain, effects, isDraft }: { stage: ClinicStage; effects: Effects; plain: PlainGuides | null; isDraft: boolean }) {
  const { sides, shown, player, kind, can3d, showMethod, showPicture } = stage;
  const tabs = [...(shown.versions.length > 0 ? ([["motion", "Animation"]] as const) : []), ...(can3d ? ([["3d", "3D model"]] as const) : []), ["2d", "2D diagram"] as const];
  return (
    <div className="clinic-page clinic-show" data-clinic-method={shown.id} data-clinic-picture={kind}>
      <h1 className={sides.length === 1 ? "title-display clinic-show-title" : "sr-only"}>{sides.length === 1 ? shown.title : `${sides[0].title} and ${sides[1].title}: how they work`}</h1>
      <div className="clinic-figure">
        <div className="clinic-switches">
          {sides.length === 2 && <Segmented label="Method shown" size="large" options={sides.map((s) => [s.id, s.title] as const)} value={shown.id} onChange={showMethod} />}
          <Segmented label="Picture type" size={sides.length === 2 ? "small" : "large"} options={tabs} value={kind} onChange={showPicture} />
        </div>
        {kind === "motion" && player ? (
          <ExplainerFigure player={{ ...player, versions: shown.versions, select: stage.showVersion }} isDraft={isDraft} className="mx-auto lg:max-w-[max(22rem,calc((100dvh-25.5rem)*1.3333))]" />
        ) : (
          <Still stage={stage} isDraft={isDraft} />
        )}
      </div>
      <div className="clinic-words">
        <Effectiveness key={`${shown.id}-effect`} id="clinic-effect" effects={effects[shown.id]} />
        {kind === "motion" && player ? <Mechanisms stage={stage} player={player} /> : <Parts stage={stage} />}
        <KeyPoints key={shown.id} title={shown.title} pros={plain ? [plain[shown.id].like] : shown.method.displayDraft.pros} cons={plain ? [plain[shown.id].tricky] : shown.method.displayDraft.cons} />
      </div>
    </div>
  );
}

function Still({ stage, isDraft }: { stage: ClinicStage; isDraft: boolean }) {
  const { shown, state, dispatch, kind } = stage;
  const visual = VISUALS[shown.id];
  const target = shown.targets.find((t) => t.id === state.targetId) ?? null;
  const drawing = (
    <Stage subject={shown.id} view={state.view} targetId={state.targetId} targets={shown.targets} thinLining={visual.thinLining} onSelect={(id) => dispatch({ type: "focus", targetId: id })} label={`${shown.title}: ${visual.views[state.view]}${target ? `, ${target.name} highlighted` : ""}. Illustration.`} />
  );
  return (
    <div className="flex flex-col items-center">
      <div className="w-full max-w-[36rem] lg:max-w-[max(21rem,calc(100dvh-24rem))]">{kind === "3d" ? <ModelViewer state={state} dispatch={dispatch} title={shown.title} memoryKey="clinic" drawing={drawing} /> : drawing}</div>
      <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
        <ViewSwitch views={Object.entries(visual.views)} view={state.view} onChange={(view) => dispatch({ type: "view", view: view as ViewId })} />
        {(state.targetId || kind === "3d") && (
          <button type="button" onClick={() => dispatch({ type: "reset" })} className="link-action">
            Reset view
          </button>
        )}
      </div>
      <p className="mt-1 text-center text-base text-ink-soft">{illustrationNote(isDraft, kind === "3d" ? state.view : undefined)}</p>
    </div>
  );
}

/** The same step for each method, with the one on screen lit. */
function Mechanisms({ stage, player }: { stage: ClinicStage; player: ExplainerPlayer }) {
  const { step } = useClockState(player);
  const { explainer } = player;
  const anchor = explainer.steps[step].anchor ?? "delivery";
  return (
    <div className="space-y-5">
      {stage.sides.map(({ id, title, versions }) => {
        const lit = id === stage.shown.id;
        const version = lit ? explainer : (versions.find((v) => v.id === stage.open[id]) ?? versions[0]);
        if (!version) return null;
        const same = lit ? explainer.steps[step] : matchingStep(version, anchor);
        return (
          <div key={id} data-clinic-words={id} data-lit={lit || undefined} className={`border-l-[4px] pl-5 ${lit ? "border-action" : "border-rule"}`}>
            <h2 className={`text-base font-semibold ${lit ? "text-action" : "text-ink-soft"}`}>
              {title}
              {version.variant && ` · ${version.variant}`}
            </h2>
            <p className="font-display text-[min(2rem,8vw)] leading-[1.12] text-primary">{same.name}</p>
            <p className="mt-1">{version.text.find((t) => t.id === same.id)?.caption}</p>
          </div>
        );
      })}
    </div>
  );
}

function Parts({ stage }: { stage: ClinicStage }) {
  const { shown, state, dispatch } = stage;
  const target = shown.targets.find((t) => t.id === state.targetId);
  const extra = target ? null : findExtra(shown.id, state.targetId);
  return (
    <div>
      <h2 className="font-semibold text-action">{shown.title}</h2>
      <div className="mt-2 flex flex-wrap gap-2.5">
        {shown.targets.map((t) => (
          <button key={t.id} type="button" aria-pressed={state.targetId === t.id} onClick={() => dispatch({ type: "focus", targetId: t.id })} className={`btn ${state.targetId === t.id ? "bg-action text-white" : "btn-quiet"}`}>
            {t.name}
          </button>
        ))}
      </div>
      <p aria-live="polite" data-clinic-words={shown.id} className="mt-3 min-h-[3.2em] text-lg">
        {state.missing ? "There is no drawing for that yet." : target ? target.passage : extra ? `${extra.name}. This guide does not describe this part yet.` : shown.method.displayDraft.summary}
      </p>
    </div>
  );
}

function KeyPoints({ title, pros, cons }: { title: string; pros: string[]; cons: string[] }) {
  return (
    <section aria-label={`Key points: ${title}`} className="mt-7 grid gap-x-8 gap-y-4 border-t border-rule pt-5 sm:grid-cols-2">
      {([["What you might like", pros], ["What can be tricky", cons]] as const).map(([heading, items]) => (
        <div key={heading}>
          <h3 className="font-semibold text-action">{heading}</h3>
          <ul className="mt-1 space-y-1.5">
            {items.map((i) => (
              <li key={i}>
                <Inline text={stripBullet(i)} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
