"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { compareHref, type MethodId } from "@/lib/content/ids";
import type { Effects } from "@/lib/content/effectiveness";
import type { PairStory } from "@/lib/content/pairs";
import type { PageAction } from "@/lib/ask/types";
import { addQuestion, useVisitQuestions } from "@/lib/client/visit-list";
import { AskPage, useAskFigure } from "../ask/ask-here";
import { CompareMemory, GuideLink } from "../compare-memory";
import { EffectNumbers } from "../effectiveness";
import { ExplainerFigure } from "../explainer/explainer-figure";
import { motionScene, orderPlayer, useClockState, useExplainer, type ExplainerPlayer } from "../explainer/use-explainer";
import { Icon } from "../icons";
import { Terms } from "../terms/terms";

/** Which beat of the film an answer about one method and topic belongs to. */
const BEATS: Record<string, string[]> = { how: ["delivery", "routine"], delivery: ["@", "delivery"], device: ["@", "procedure"], periods: ["periods"], hormones: ["hormones", "delivery"], duration: ["routine", "tradeoff"], what: ["routine", "delivery"], pain: ["procedure", "tradeoff"], tradeoffs: ["tradeoff", "procedure"], missed: ["tradeoff", "routine"] };

/**
 * One comparison, one story: a question, one line about the pair, and one film
 * with both methods in it from start to finish. Everything else is below.
 */
export function ComparePage({ story, effects, isDraft, note, part, row, children }: { story: PairStory; effects: Effects; isDraft: boolean; note: ReactNode; part?: string; row?: string; children: ReactNode }) {
  const films = useMemo(() => [story.film], [story]);
  const player = useExplainer(films);
  return player && <Page {...{ story, effects, isDraft, note, part, row, player }}>{children}</Page>;
}

function Page({ story, effects, isDraft, note, part, row, children, player }: { story: PairStory; effects: Effects; isDraft: boolean; note: ReactNode; part?: string; row?: string; children: ReactNode; player: ExplainerPlayer }) {
  const { a, b, titles, rows, film } = story;
  const pair = `${a}+${b}`;
  const { step, started } = useClockState(player);
  const now = film.steps[step].id;
  const [lens, setLens] = useState<string | null>(null);
  const picture = useRef<HTMLDivElement>(null);
  const known = useCallback((id: unknown) => film.steps.some((s) => s.id === id), [film]);

  // Back from a guide, or a link to one part: rest on it, and play nothing.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current || !part || !known(part)) return;
    arrived.current = true;
    player.cue(film.id, part);
  }, [part, known, player, film]);
  useEffect(() => {
    if (!started) return;
    window.history.replaceState(null, "", `${compareHref(a, b)}&part=${now}`);
  }, [started, now, a, b]);

  const stepFor = (action: PageAction): string | null => {
    if (action.type === "row") return null;
    if (action.type !== "figure" || (action.methodId !== a && action.methodId !== b)) return null;
    const topic = action.id.split(":").at(-1) ?? "";
    const wanted = (BEATS[topic] ?? []).map((s) => (s === "@" ? action.methodId : s));
    return [action.stepId, ...wanted].find(known) ?? null;
  };
  useAskFigure({
    key: `film:${pair}`,
    element: () => picture.current,
    fit: (action) => (stepFor(action) ? "now" : null),
    show: (action) => void player.cue(film.id, stepFor(action)!),
    play: (action) => void player.cue(film.id, stepFor(action)!, true),
    mark: () => `${film.id}|${step}`,
    save: player.save,
    scene: () => motionScene(`film:${pair}`, player),
    order: (order) => orderPlayer(player, order),
  });

  const guide = (id: MethodId, title: string) => (
    <GuideLink pair={pair} focusKey={`guide:${id}`} href={`/birth-controls/${id}?a=${a}&b=${b}${started ? `&part=${now}` : ""}`} className="link-action">
      {title} guide <Icon name="arrow" className="size-4" />
    </GuideLink>
  );

  return (
    <CompareMemory pair={pair} row={row}>
      <AskPage kind="compare" methods={[{ id: a, title: titles[0] }, { id: b, title: titles[1] }]} back="Back to comparison" />
      <div className="wrap" data-compare={pair}>
        <div className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-6 pt-2 md:pt-4">
          <Link href={`${compareHref(a, b)}&change=a`} className="link-action font-medium! no-underline! hover:underline!">
            <Icon name="back" /> Change methods
          </Link>
          {note}
        </div>
        <header className="compare-top" data-ask-topic="how">
          <div className="compare-name">
            <h1 className="title-display text-[min(2.25rem,9.5vw)]! md:text-[clamp(2.25rem,3.6vw,3.25rem)]!">
              {titles[0]} <span className="text-ink-soft">or</span> {lowerFirst(titles[1])}?
            </h1>
            <p data-takeaway className="mt-3 text-[1.125rem] leading-[1.5] md:text-[1.25rem]">
              <Terms text={story.takeaway} />
            </p>
          </div>
          <div className="compare-figure" ref={picture}>
            <ExplainerFigure player={player} title={film.title} heads={titles} isDraft={isDraft} />
          </div>
          <div className="compare-more">
            <h2 id="lens" className="font-bold">What matters most to you?</h2>
            <p className="text-[0.9375rem] text-ink-soft">Pick one to jump to that part. Or watch it all.</p>
            <div role="group" aria-labelledby="lens" className="mt-2 flex flex-wrap gap-2">
              {rows.filter((r) => r.beat).map((r) => (
                <button
                  key={r.criterion}
                  type="button"
                  aria-pressed={lens === r.criterion}
                  onClick={() => {
                    const on = lens !== r.criterion;
                    setLens(on ? r.criterion : null);
                    if (on) player.cue(film.id, r.beat);
                  }}
                  className={`min-h-[44px] rounded-full border-[1.5px] px-4 text-[0.9375rem] font-semibold transition-colors ${lens === r.criterion ? "border-action bg-action text-white" : "border-control/60 text-primary hover:bg-selected"}`}
                >
                  {r.lens}
                </button>
              ))}
            </div>
            <a href="#compare-help" className="link-action mt-3 no-underline! hover:underline!">
              Risks and when to get help
            </a>
          </div>
        </header>

        <section aria-labelledby="glance" data-row="glance" data-ask-topic="what" className="mt-12">
          <h2 id="glance" className="title-section">
            At a glance
          </h2>
          <div role="table" aria-label={`${titles[0]} and ${titles[1]}`} className="compare-table mt-4">
            <div role="row" className="compare-row compare-row-head">
              <span role="columnheader" className="sr-only">Question</span>
              <span role="columnheader">{titles[0]}</span>
              <span role="columnheader">{titles[1]}</span>
            </div>
            {effects[a] && effects[b] && (
              <div role="row" data-criterion="effectiveness" className="compare-row">
                <span role="rowheader" className="font-bold text-primary">How well does it work in the first year?</span>
                {[a, b].map((m) => (
                  <span key={m} role="cell" data-ask-method={m}>
                    {effects[m]!.map((e) => (
                      <span key={e.variant ?? m} className="block">
                        {e.label && <span className="block font-semibold">{e.label}</span>}
                        <EffectNumbers effect={e} />
                      </span>
                    ))}
                  </span>
                ))}
              </div>
            )}
            {[...rows].sort((x, y) => Number(y.criterion === lens) - Number(x.criterion === lens)).map((r) => (
              <div key={r.criterion} role="row" data-criterion={r.criterion} data-lit={lens === r.criterion || undefined} className="compare-row">
                <span role="rowheader" className="font-bold text-primary">{r.lens}</span>
                <span role="cell" data-ask-method={a}>
                  <Terms text={r.a} />
                </span>
                <span role="cell" data-ask-method={b}>
                  <Terms text={r.b} />
                </span>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-8">
            {guide(a, titles[0])}
            {guide(b, titles[1])}
          </div>
        </section>
        <VisitQuestion text={story.question} />
        {children}
      </div>
    </CompareMemory>
  );
}

const lowerFirst = (title: string) => (/^(The|Condoms|Tubal|Emergency)\b/.test(title) ? title[0].toLowerCase() + title.slice(1) : title);

/** Ends with a question, not a winner. */
function VisitQuestion({ text }: { text: string }) {
  const saved = useVisitQuestions().some((q) => q.text === text);
  return (
    <section aria-label="A question to bring" className="mt-10 rounded-card bg-learn px-5 py-5 md:flex md:items-center md:justify-between md:gap-8 md:px-7">
      <div>
        <p className="text-[0.9375rem] font-semibold text-action">You could ask a doctor, nurse or pharmacist</p>
        <p className="mt-0.5 text-[1.1875rem] leading-snug font-semibold text-primary">{text}</p>
      </div>
      {saved ? (
        <Link href="/appointment" className="link-action shrink-0">
          <Icon name="check" /> Saved. See your list
        </Link>
      ) : (
        <button type="button" onClick={() => addQuestion(text)} className="btn btn-primary mt-3 shrink-0 md:mt-0">
          Save for a visit
        </button>
      )}
    </section>
  );
}
