"use client";

import { useEffect, useMemo, useState } from "react";
import type { MethodCard } from "@/lib/content/selectors";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { ANCHORS, matchingStep, type Anchor } from "@/lib/explainer/steps";
import { ExplainerFigure } from "./explainer-figure";
import { useClockState, useExplainer } from "./use-explainer";

export type ExplainerSide = { card: MethodCard; explainers: ExplainerContent[] };
export type ExplainerPlace = { who: string; how: Anchor };

const isAnchor = (value: unknown): value is Anchor => ANCHORS.some(([id]) => id === value);

/**
 * One moving figure for two methods. Switching method keeps the idea being
 * looked at, not the moment in time, because the timings mean nothing.
 */
export function CompareExplainer({ sides, isDraft, start, onPlace }: { sides: [ExplainerSide, ExplainerSide]; isDraft: boolean; start: { who?: string; how?: string }; onPlace: (place: ExplainerPlace) => void }) {
  const all = useMemo(() => sides.flatMap((s) => s.explainers), [sides]);
  const [first] = useState(() => {
    const side = sides.find((s) => s.card.id === start.who) ?? sides[0];
    return isAnchor(start.how) && side.explainers[0] ? { id: side.explainers[0].id, anchor: start.how } : undefined;
  });
  const player = useExplainer(all, first);
  if (!player || sides.some((s) => s.explainers.length === 0)) return null;
  return <Figure player={player} sides={sides} isDraft={isDraft} onPlace={onPlace} />;
}

function Figure({ player, sides, isDraft, onPlace }: { player: NonNullable<ReturnType<typeof useExplainer>>; sides: [ExplainerSide, ExplainerSide]; isDraft: boolean; onPlace: (place: ExplainerPlace) => void }) {
  const { step, started } = useClockState(player);
  const { explainer } = player;
  const anchor = explainer.steps[step].anchor ?? "delivery";
  // Remember which version of each method was last open.
  const [open, setOpen] = useState<Record<string, string>>({});
  const shown = sides.find((s) => s.card.id === explainer.methodId) ?? sides[0];
  const own = { ...player, versions: shown.explainers, select: (id: string) => (setOpen((o) => ({ ...o, [shown.card.id]: id })), player.select(id)) };

  useEffect(() => {
    if (started) onPlace({ who: explainer.methodId, how: anchor });
  }, [started, explainer.methodId, anchor, onPlace]);

  return (
    <div className="wrap grid items-start gap-x-12 gap-y-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <div role="group" aria-label="Method playing" className="mx-auto grid w-full max-w-[34rem] grid-cols-2 rounded-full bg-primary/8 p-[3px]">
          {sides.map(({ card, explainers }) => (
            <button
              key={card.id}
              type="button"
              aria-pressed={card.id === shown.card.id}
              onClick={() => player.select(open[card.id] ?? explainers[0].id, started ? anchor : undefined)}
              className={`min-h-[48px] rounded-full px-3 text-[min(1rem,4.6vw)] leading-tight font-semibold transition-colors ${card.id === shown.card.id ? "bg-surface text-primary shadow-panel" : "text-ink-soft hover:text-primary"}`}
            >
              {card.title}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Idea to compare" className="grid grid-cols-3 rounded-full border-[1.5px] border-control p-[2px] lg:self-start">
          {ANCHORS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={started && anchor === id} onClick={() => player.act({ type: "step", to: matchingStep(explainer, id).id })} className={`min-h-[46px] rounded-full px-1.5 text-[min(0.9375rem,3.9vw)] leading-tight font-semibold transition-colors ${started && anchor === id ? "bg-primary text-white" : "text-primary hover:bg-selected"}`}>
              {name}
            </button>
          ))}
        </div>
      <div>
        <ExplainerFigure player={own} title={shown.card.title} isDraft={isDraft} width="mx-auto lg:max-w-[max(20rem,calc((100dvh-33rem)*1.3333))]" />
      </div>

      <div className="lg:pt-2">
        <div className="flex flex-col gap-6">
          {sides.map(({ card, explainers }) => {
            const version = card.id === shown.card.id ? explainer : (explainers.find((e) => e.id === open[card.id]) ?? explainers[0]);
            const same = matchingStep(version, anchor), lit = card.id === shown.card.id;
            return (
              <div key={card.id} data-mechanism={card.id} data-lit={lit || undefined} className={`border-l-[3px] pl-5 transition-colors duration-300 ${lit ? "border-action" : "border-rule"}`}>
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
        <p className="mt-6 text-sm text-ink-soft">The two animations line up by idea, not by time. Their speed says nothing about how fast or how well a method works.</p>
      </div>
    </div>
  );
}
