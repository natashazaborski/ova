"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ReactNode } from "react";
import { compareHref, type MethodId } from "@/lib/content/ids";
import type { ExplainerContent } from "@/lib/explainer/captions";
import type { ResolvedTarget } from "@/lib/content/passages";
import type { MethodCard } from "@/lib/content/selectors";
import { stripBullet } from "@/lib/content/text";
import { findPart, has3d } from "@/lib/viewer/manifest";
import { findExtra, findTarget, VISUALS, type TopicId } from "@/lib/visual/registry";
import { initialComparison, visualReducer } from "@/lib/visual/state";
import type { AskFigure } from "./ask/ask-types";
import { AskHere, AskPage, useAskFigure } from "./ask/ask-here";
import { orderState, saveState, sceneOf } from "./ask/figure-scene";
import { useAsk } from "./ask/ask-provider";
import { MethodArt } from "./art/method-art";
import { CompareMemory, GuideLink } from "./compare-memory";
import { CompareExplainer, type ExplainerPlace } from "./explainer/compare-explainer";
import { Icon } from "./icons";
import { Segmented } from "./segmented";
import { Deeper, Inline, RichText } from "./rich-text";
import { ModelViewer, ModeSwitch } from "./viewer/model-viewer";
import { illustrationNote } from "./visual/figure-panel";
import { Stage } from "./visual/stage";

export type CompareSide = {
  card: MethodCard;
  pros: string[];
  cons: string[];
  targets: ResolvedTarget[];
  /** Keea's short line on the cycle, word for word. */
  cycle: string;
  cycleDetail: string;
  /** The scientific level for each topic. */
  deviceScience: string;
  explainers: ExplainerContent[];
};

type Props = {
  a: CompareSide;
  b: CompareSide;
  isDraft: boolean;
  topic?: string;
  show?: string;
  mode?: string;
  who?: string;
  how?: string;
  row?: string;
  badge: ReactNode;
  notice: ReactNode;
  /** Row ID to guide section, for opening a guide at the right place. */
  rowSections: Record<string, string>;
  children: ReactNode;
};

/** Pixels from the top of the window where the current row is read. */
const READING_LINE = 280;

const TOPICS: [TopicId, string][] = [
  ["device", "Device"],
  ["cycle", "Cycle changes"],
];

export function CompareExperience({ a, b, isDraft, topic, show, mode, who, how, row, badge, notice, rowSections, children }: Props) {
  const sides = [a, b];
  const pair = `${a.card.id}+${b.card.id}`;
  const [state, dispatch] = useReducer(visualReducer, null, () => initialComparison(a.card.id, b.card.id, topic, show, isDraft ? mode : undefined));
  const [currentRow, setCurrentRow] = useState("overview");
  const root = useRef<HTMLDivElement>(null);
  const touched = useRef(false);

  // The explainer keeps its own place, so a guide visit can return to it.
  const [watched, setWatched] = useState<ExplainerPlace | null>(null);
  const onPlace = useCallback((next: ExplainerPlace) => {
    touched.current = true;
    setWatched((now) => (now?.who === next.who && now.how === next.how ? now : next));
  }, []);
  const mechanisms = useMemo(() => [a, b].map(({ card, explainers }) => ({ card, explainers })) as [Pick<CompareSide, "card" | "explainers">, Pick<CompareSide, "card" | "explainers">], [a, b]);

  const topicParam = state.topic ?? "none";
  const place = `&topic=${topicParam}&show=${state.methodId}${state.mode === "3d" ? "&mode=3d" : ""}${watched ? `&who=${watched.who}&how=${watched.how}` : ""}`;

  // The URL holds the whole view, so Back, reload and sharing all return to it.
  useEffect(() => {
    if (!touched.current) return;
    window.history.replaceState(null, "", compareHref(a.card.id, b.card.id) + place);
  }, [a.card.id, b.card.id, place]);

  const act: typeof dispatch = (action) => {
    touched.current = true;
    dispatch(action);
  };

  // Ask Ova moves this stage through the same reducer as the buttons.
  const { note } = useAsk();
  const stage = useRef<HTMLDivElement>(null);
  const onPair = (id: unknown) => id === a.card.id || id === b.card.id;
  const figure: AskFigure = {
    key: `difference:${pair}`,
    element: () => stage.current,
    fit: (action) => (action.type === "figure" && action.methodId !== "cycle" && onPair(action.methodId) && findTarget(action.methodId, action.targetId) ? (state.mode !== "3d" || (state.methodId === action.methodId && findPart(action.methodId, action.targetId)?.views.includes(state.view)) ? "now" : "switch") : null),
    show: (action) => {
      if (action.type !== "figure" || action.methodId === "cycle" || !action.targetId) return;
      act({ type: "method", methodId: action.methodId });
      act({ type: "focus", targetId: action.targetId });
    },
    solid: (action) => {
      if (action.type !== "figure" || action.methodId === "cycle" || !action.solid || !isDraft || !has3d(action.methodId) || !onPair(action.methodId)) return null;
      const { methodId, solid: part } = action;
      if (state.mode === "3d" && state.methodId === methodId && state.targetId === part) return null;
      return () => {
        act({ type: "method", methodId });
        act({ type: "mode", mode: "3d" });
        act({ type: "focus", targetId: part, camera: true });
      };
    },
    mark: () => `${state.methodId}|${state.mode}|${state.view}|${state.targetId}`,
    save: () => saveState(dispatch, state, pair),
    scene: () => sceneOf(`difference:${pair}`, state, isDraft && has3d(state.methodId)),
    order: (order) => orderState(act, order),
  };
  useAskFigure(figure);

  // Notes which criterion is being read, so a guide can open to match it.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let found = "overview";
      for (const el of root.current?.querySelectorAll<HTMLElement>("[data-row]") ?? []) {
        if (el.getBoundingClientRect().top < READING_LINE) found = el.dataset.row ?? found;
      }
      setCurrentRow(found);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, []);

  const section = currentRow === "mechanism" ? "how" : currentRow === "difference" ? (state.sectionId ?? "how") : (rowSections[currentRow] ?? "overview");
  const shown = a.card.id === state.methodId ? a : b;
  const visual = VISUALS[state.methodId];
  const target = shown.targets.find((t) => t.id === state.targetId) ?? null;
  const can3d = isDraft && has3d(state.methodId);
  const solid = can3d && state.mode === "3d";
  const chosenName = target?.name ?? findExtra(state.methodId, state.targetId)?.name;
  // Only the parts being compared are offered here. Guides show the rest.
  const topicTargets = shown.targets.filter((t) => Object.values(visual.topics).includes(t.id) || t.id === state.targetId);

  const drawing = (
    <Stage
      subject={state.methodId}
      view={state.view}
      targetId={state.targetId}
      targets={topicTargets}
      thinLining={visual.thinLining}
      onSelect={(id) => act({ type: "focus", targetId: id })}
      label={`${shown.card.title}: ${visual.views[state.view]}${target ? `, ${target.name} highlighted` : ""}. Illustration.`}
    />
  );

  return (
    <CompareMemory pair={pair} row={row}>
      <AskPage kind="compare" methods={sides.map(({ card }) => ({ id: card.id, title: card.title }))} back="Back to comparison" />
      <div ref={root}>
        <section aria-label="Overview" className="bg-stage">
          <div className="wrap pt-5 pb-6 md:pt-5">
            <div className="flex flex-wrap items-center justify-between gap-x-6">
              {badge}
              <div className="flex flex-wrap gap-x-6">
                <Link href={`${compareHref(a.card.id, b.card.id)}&change=a`} className="link-action">
                  Change methods
                </Link>
                <Link href={compareHref(b.card.id, a.card.id)} replace scroll={false} className="link-action">
                  <Icon name="swap" className="size-4" /> Swap sides
                </Link>
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-x-4 md:gap-x-16">
              {sides.map(({ card }) => (
                <MethodArt key={card.id} id={card.id} className="mx-auto w-full max-w-[24rem] md:h-[min(33dvh,20rem)] md:max-w-none" />
              ))}
            </div>
            <h1 className="mt-2 grid grid-cols-2 gap-x-4 text-center font-display text-[min(2rem,8.4vw)] leading-[1.02] tracking-[-0.012em] md:gap-x-16 md:text-[min(3.75rem,6vw)]">
              <span>{a.card.title}</span>
              <span className="sr-only"> and </span>
              <span>{b.card.title}</span>
            </h1>
          </div>
        </section>

        <div data-sticky-bar className="sticky top-(--header-height) z-20 border-b border-rule bg-canvas">
          <div className="wrap grid grid-cols-2 gap-x-4 md:gap-x-16">
            {sides.map(({ card }) => (
              <GuideLink
                key={card.id}
                pair={pair}
                focusKey={`guide:${card.id}`}
                href={`/birth-controls/${card.id}?a=${a.card.id}&b=${b.card.id}${place}&row=${currentRow}#${card.id}-${section}`}
                className="group flex min-h-[48px] items-center justify-center gap-1.5 py-1.5 text-center text-[min(1rem,4.6vw)] leading-tight font-semibold text-primary"
              >
                <span className="group-hover:underline">{card.title}<span className="max-sm:sr-only"> guide</span>
                </span>
                <Icon name="arrow" className="size-4 text-action" />
              </GuideLink>
            ))}
          </div>
        </div>

        <div className="wrap grid gap-x-16 gap-y-7 py-7 md:grid-cols-2 md:gap-y-5 md:py-7">
          <Points title="Potential benefits" sides={sides} pick="pros" />
          <Points title="Trade-offs" sides={sides} pick="cons" />
        </div>

        {notice}

        {a.explainers.length > 0 && b.explainers.length > 0 && (
          <section data-row="mechanism" data-ask-topic="how" aria-labelledby={`${pair}-mechanism`} className="pt-5 pb-8 md:py-12">
            <h2 id={`${pair}-mechanism`} data-return-key="mechanism" tabIndex={-1} className="title-display wrap mb-4 outline-none md:mb-5">
              Compare how they work
            </h2>
            <CompareExplainer sides={mechanisms} isDraft={isDraft} start={{ who, how }} onPlace={onPlace} askId={`${pair}-ask-mechanism`} />
          </section>
        )}

        <section data-row="difference" data-ask-topic={state.topic === "cycle" ? "periods" : "device"} aria-labelledby={`${pair}-difference`} className="mt-2 bg-stage">
          <div className="mx-auto grid max-w-[1360px] items-center gap-x-10 px-[16px] py-7 md:px-[24px] lg:has-[[data-ask-panel]]:items-start lg:min-h-[calc(100dvh-var(--header-height)-49px)] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-8">
            <div className="flex flex-col lg:pl-[clamp(0px,3vw,56px)]">
              <h2 id={`${pair}-difference`} data-return-key="difference" tabIndex={-1} className="title-display outline-none">
                See the difference
              </h2>
              <Segmented label="What to compare" options={TOPICS} value={state.topic} onChange={(id) => act({ type: "topic", topic: id })} className="mt-3 max-w-[22rem] lg:mt-5" />
              <div className="mt-8 hidden lg:block">
                <Answers sides={sides} topic={state.topic ?? "device"} shownId={state.methodId} />
              </div>
              <AskHere id={`${pair}-ask-difference`} topic={state.topic === "cycle" ? "periods" : "device"} label="the difference" className="mt-3" />
            </div>

            <div className="mt-4 flex flex-col items-center lg:sticky lg:top-[calc(var(--header-height)+60px)] lg:mt-0">
              <Segmented
                label="Method shown"
                size="large"
                className="relative z-10 max-w-[30rem]"
                options={sides.map(({ card }) => [card.id, card.title] as const)}
                value={state.methodId as MethodId}
                onChange={(id) => {
                  act({ type: "method", methodId: id });
                  note({ methodId: id });
                }}
              />
              <div ref={stage} className={`mt-2 ${solid ? "w-full max-w-[24rem]" : "w-[min(100%,20rem)]"} md:w-[28rem] md:max-w-none lg:w-[min(100%,max(20rem,calc(100dvh-20rem)))]`}>
                {solid ? <ModelViewer state={state} dispatch={act} title={shown.card.title} memoryKey={pair} drawing={drawing} /> : drawing}
              </div>
              {can3d && (
                <div className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
                  <ModeSwitch state={state} dispatch={act} />
                  {solid && (
                    <button type="button" onClick={() => act({ type: "view", view: state.view === "object" ? "body" : "object" })} className="link-action">
                      {state.view === "object" ? "See where it sits" : "See the device"}
                    </button>
                  )}
                  {solid && (
                    <button type="button" onClick={() => act({ type: "reset" })} className="link-action">
                      Reset view
                    </button>
                  )}
                </div>
              )}
              {solid && chosenName && !target && <p className="mt-1 text-center text-[0.9375rem]">{chosenName}. This guide does not describe this part yet.</p>}
              <div className="order-last mt-4 flex flex-wrap items-center justify-center gap-x-5 text-center text-sm lg:order-none lg:mt-0 text-ink-soft">
                <p className="max-w-[30rem]">
                  {state.missing ? "There is no drawing for this topic. The answer is in the text. " : ""}
                  {illustrationNote(isDraft, solid ? state.view : undefined)}
                </p>
                {state.targetId && !solid && (
                  <button type="button" onClick={() => act({ type: "reset" })} className="link-action text-[0.9375rem]">
                    Reset
                  </button>
                )}
              </div>
              <div className="mt-1 w-full lg:hidden">
                <Answers sides={sides} topic={state.topic ?? "device"} shownId={state.methodId} />
              </div>
            </div>
          </div>
        </section>

        {children}
      </div>
    </CompareMemory>
  );
}

function Points({ title, sides, pick }: { title: string; sides: CompareSide[]; pick: "pros" | "cons" }) {
  return (
    <section aria-label={title} data-ask-topic={pick === "pros" ? "benefits" : "tradeoffs"} className="md:col-span-2">
      <h2 className="mb-3 text-base md:text-center font-semibold text-action md:mb-1">{title}</h2>
      <div className="grid gap-x-16 gap-y-5 md:grid-cols-2 md:text-center">
        {sides.map((side) => (
          <div key={side.card.id} data-ask-method={side.card.id}>
            <h3 className="mb-1 font-semibold md:sr-only">{side.card.title}</h3>
            <ul className="space-y-1 text-[1.0625rem] leading-[1.45] md:text-lg">
              {side[pick].map((item) => (
                <li key={item}>
                  <Inline text={stripBullet(item)} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

/** Both answers to one question. The one on stage is lit; both stay readable. */
function Answers({ sides, topic, shownId }: { sides: CompareSide[]; topic: TopicId; shownId: string }) {
  return (
    <div className="flex flex-col gap-7">
      {sides.map(({ card, targets, cycle, cycleDetail, deviceScience }) => {
        const shown = card.id === shownId;
        const targetId = VISUALS[card.id].topics[topic];
        const target = targets.find((t) => t.id === targetId);
        const [lead, detail] = topic === "device" ? [target?.name ?? card.title, target?.passage ?? card.summary] : [cycle, target?.passage ?? cycleDetail];
        return (
          <div key={card.id} data-ask-method={card.id} data-answer={card.id} data-lit={shown || undefined} className={`answer border-l-[3px] pl-5 transition-colors duration-300 ${shown ? "border-action" : "border-rule max-lg:order-last"}`}>
            <h3 className={`text-base font-semibold ${shown ? "text-action" : "text-ink-soft"}`}>{card.title}</h3>
            <p className="font-display text-[min(1.875rem,8vw)] leading-[1.15] text-primary">{lead}</p>
            <p className="mt-1.5 max-w-[32rem]">
              <span className="passage" data-active={shown || undefined}>
                {detail}
              </span>
            </p>
            {shown && (
              <Deeper key={topic}>
                <RichText markdown={topic === "device" ? deviceScience : cycleDetail} />
              </Deeper>
            )}
          </div>
        );
      })}
    </div>
  );
}
