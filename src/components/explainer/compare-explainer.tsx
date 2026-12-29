"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { PageAction } from "@/lib/ask/types";
import type { MethodId } from "@/lib/content/ids";
import type { MethodCard } from "@/lib/content/selectors";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { ANCHORS, matchingStep, type Anchor } from "@/lib/explainer/steps";
import { AskHere, useAskFigure } from "../ask/ask-here";
import { useAsk } from "../ask/ask-provider";
import { Segmented } from "../segmented";
import { ExplainerFigure } from "./explainer-figure";
import { motionScene, orderPlayer, useClockState, useExplainer } from "./use-explainer";

export type ExplainerSide = { card: MethodCard; explainers: ExplainerContent[] };
export type ExplainerPlace = { who: string; how: Anchor };

const isAnchor = (value: unknown): value is Anchor => ANCHORS.some(([id]) => id === value);

/**
 * One moving figure for two methods. Switching method keeps the idea being
 * looked at, not the moment in time, because the timings mean nothing.
 */
export function CompareExplainer({ sides, isDraft, start, onPlace, askId }: { sides: [ExplainerSide, ExplainerSide]; isDraft: boolean; start: { who?: string; how?: string }; onPlace: (place: ExplainerPlace) => void; askId: string }) {
  const all = useMemo(() => sides.flatMap((s) => s.explainers), [sides]);
  const [first] = useState(() => {
    const side = sides.find((s) => s.card.id === start.who) ?? sides[0];
    return isAnchor(start.how) && side.explainers[0] ? { id: side.explainers[0].id, anchor: start.how } : undefined;
  });
  const player = useExplainer(all, first);
  if (!player || sides.some((s) => s.explainers.length === 0)) return null;
  return <Figure player={player} sides={sides} isDraft={isDraft} onPlace={onPlace} askId={askId} arrived={Boolean(first)} />;
}

function Figure({ player, sides, isDraft, onPlace, askId, arrived }: { askId: string; arrived: boolean; player: NonNullable<ReturnType<typeof useExplainer>>; sides: [ExplainerSide, ExplainerSide]; isDraft: boolean; onPlace: (place: ExplainerPlace) => void }) {
  const { step, started, playing } = useClockState(player);
  const { note } = useAsk();
  const picture = useRef<HTMLDivElement>(null);
  const { explainer } = player;
  const anchor = explainer.steps[step].anchor ?? "delivery";
  // Remember which version of each method was last open.
  const [open, setOpen] = useState<Record<string, string>>({});
  const shown = sides.find((s) => s.card.id === explainer.methodId) ?? sides[0];
  const own = { ...player, versions: shown.explainers, select: (id: string) => (setOpen((o) => ({ ...o, [shown.card.id]: id })), note({ methodId: shown.card.id, variant: id }), player.select(id)) };

  const at = (action: PageAction) => {
    if (action.type !== "figure" || !action.stepId || !action.explainerId || !sides.some((s) => s.card.id === action.methodId)) return null;
    const same = action.anyVersion && explainer.methodId === action.methodId && explainer.steps.some((s) => s.id === action.stepId);
    return { id: same ? explainer.id : action.explainerId, stepId: action.stepId, methodId: action.methodId };
  };
  const cue = (action: PageAction, play: boolean) => {
    const to = at(action);
    if (!to) return;
    setOpen((o) => ({ ...o, [to.methodId]: to.id }));
    player.cue(to.id, to.stepId, play);
  };
  useAskFigure({
    key: askId,
    element: () => picture.current,
    fit: (action) => (at(action) ? "now" : null),
    show: (action) => cue(action, false),
    play: (action) => cue(action, true),
    mark: () => `${explainer.id}|${step}`,
    save: player.save,
    scene: () => motionScene(askId, player),
    order: (order) => orderPlayer(player, order),
  });
  // Watching a method, or arriving at one, is a choice. Resting on it is not.
  useEffect(() => {
    if (playing) note({ methodId: explainer.methodId as MethodId });
  }, [playing, explainer.methodId, note]);
  useEffect(() => {
    if (arrived) note({ methodId: player.explainer.methodId as MethodId });
    // Once, for the place named in the address.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (started) onPlace({ who: explainer.methodId, how: anchor });
  }, [started, explainer.methodId, anchor, onPlace]);

  return (
    <div className="wrap grid items-start gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <Segmented
        label="Method playing"
        size="large"
        className="mx-auto max-w-[34rem]"
        options={sides.map(({ card }) => [card.id, card.title] as const)}
        value={shown.card.id}
        onChange={(id) => {
          note({ methodId: id });
          player.select(open[id] ?? sides.find((s) => s.card.id === id)!.explainers[0].id, started ? anchor : undefined);
        }}
      />
      <Segmented label="Idea to compare" className="lg:self-center" options={ANCHORS} value={started ? anchor : null} onChange={(id) => player.act({ type: "step", to: matchingStep(explainer, id).id })} />
      {/* Stays beside the words while an answer opens and the page moves. */}
      <div ref={picture} className="lg:sticky lg:top-[calc(var(--header-height)+60px)]">
        <ExplainerFigure player={own} title={shown.card.title} isDraft={isDraft} width="mx-auto lg:max-w-[max(20rem,calc((100dvh-28.5rem)*1.3333))]" captionBeside ideas />
      </div>

      <div className="lg:pt-2">
        <div className="flex flex-col gap-6">
          {sides.map(({ card, explainers }) => {
            const version = card.id === shown.card.id ? explainer : (explainers.find((e) => e.id === open[card.id]) ?? explainers[0]);
            const same = matchingStep(version, anchor), lit = card.id === shown.card.id;
            return (
              <div key={card.id} data-ask-method={card.id} data-mechanism={card.id} data-lit={lit || undefined} className={`border-l-[3px] pl-5 transition-colors duration-300 ${lit ? "border-action" : "border-rule"}`}>
                <h3 className={`text-base font-semibold ${lit ? "text-action" : "text-ink-soft"}`}>
                  {card.title}
                  {version.variant && <span className="font-normal"> · {version.variant}</span>}
                </h3>
                <p className="font-display text-[min(1.75rem,7.6vw)] leading-[1.15] text-primary">{same.name}</p>
                <p className="mt-1">{version.text.find((s) => s.id === same.id)?.caption}</p>
              </div>
            );
          })}
        </div>
        <AskHere id={askId} topic="how" label="how they work" className="mt-3" />
        <p className="mt-4 text-sm text-ink-soft">The two animations line up by idea, not by time. Their speed says nothing about how fast or how well a method works.</p>
      </div>
    </div>
  );
}
