"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { Effect } from "@/lib/content/effectiveness";
import { compareHref, type MethodId } from "@/lib/content/ids";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { CHOICE } from "@/lib/choice-style";
import { AskPage } from "./ask/ask-here";
import { useAsk } from "./ask/ask-provider";
import { Effectiveness } from "./effectiveness";
import { useExplainer } from "./explainer/use-explainer";
import { FilmFigure } from "./explainer/film-figure";
import { HeroComposition } from "./hero-composition";
import { Icon } from "./icons";
import { MethodPicker } from "./method-picker";
import { Terms } from "./terms/terms";

export type HomeMethod = { id: MethodId; title: string; summary: string; the: string; how: string; like: string[]; tricky: string[]; effects: Effect[]; event: string[] | null; films: ExplainerContent[] };

const INTENTS = [
  { text: "I’m thinking about birth control", href: "/birth-controls?goal=considering" },
  { text: "I use birth control now", href: "/birth-controls?goal=using" },
  { text: "I want to compare two methods", href: "/compare" },
  { text: "I have an appointment coming up", href: "/appointment" },
  { text: "I have a question", href: "/search" },
  { text: "Something else", href: "/explore" },
];

/** Reads the method from the address, so links and Back work, and shows it whole. */
export function HomeExperience(props: { methods: HomeMethod[]; isDraft: boolean; picked?: null }) {
  return props.picked === null ? <Home {...props} asked={null} /> : <FromAddress {...props} />;
}
function FromAddress(props: { methods: HomeMethod[]; isDraft: boolean }) {
  return <Home {...props} asked={useSearchParams().get("method")} />;
}

function Home({ methods, isDraft, asked }: { methods: HomeMethod[]; isDraft: boolean; asked: string | null }) {
  const { open } = useAsk();
  const picked = methods.find((m) => m.id === asked) ?? null;
  // An everyday example until someone picks. It is labelled as one, and it is not a suggestion.
  const method = picked ?? methods.find((m) => m.id === "patch") ?? methods[0];
  return (
    <div className="wrap">
      {method ? (
        // One key for the whole screen. Words, numbers, film, sound and sources change together.
        <Method key={method.id} method={method} methods={methods} example={!picked} isDraft={isDraft} />
      ) : (
        <>
          <AskPage kind="other" methods={[]} back="Back to the page" />
          <Waiting />
        </>
      )}
      <section id="start" aria-labelledby="start-title" className="mt-14 border-t border-rule pt-8">
        <h2 id="start-title" className="title-section">
          What brings you here today?
        </h2>
        <ul className="mt-4 flex flex-wrap gap-2.5">
          {INTENTS.map(({ text, href }) => (
            <li key={text}>
              <Link
                href={href}
                // The question box opens right here. Without scripts, the link still goes to search.
                onClick={(e) => {
                  if (href !== "/search" || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  open({ trigger: e.currentTarget });
                }}
                className={CHOICE}
              >
                {text}
              </Link>
            </li>
          ))}
        </ul>
        <Link href="/birth-controls" className="link-action mt-5">
          See all methods <Icon name="arrow" />
        </Link>
      </section>
    </div>
  );
}

function Method({ method, methods, example, isDraft }: { method: HomeMethod; methods: HomeMethod[]; example: boolean; isDraft: boolean }) {
  const { id, title, summary, the, how, like, tricky, effects, event, films } = method;
  const player = useExplainer(films);
  const guide = `/birth-controls/${id}`;
  return (
    <div data-home-method={id} data-ask-method={id}>
      <AskPage kind="guide" methods={[{ id, title }]} back="Back to the page" />
      <div className="home-top" data-ask-topic="what">
        <div className="home-words">
          <p className="home-kicker">Birth control{example && <span> · example</span>}</p>
          {/* Next keeps the address and the page in step, so Back brings the last method back. */}
          <MethodPicker methods={methods} value={id} onChoose={(next) => window.history.pushState(null, "", `/?method=${next}`)} />
          <p className="home-summary">
            <Terms text={summary} />
          </p>
          <Effectiveness effects={effects} event={event} id="home-effect" />
        </div>
        <div className="home-figure">{player && <FilmFigure player={player} figureKey={`guide:${id}`} isDraft={isDraft} />}</div>
        <div className="home-more">
          <a href="#pros" className="btn btn-primary btn-big">
            See pros and cons
          </a>
          <Link href={compareHref(id)} className="link-action text-lg no-underline! hover:underline!">
            Compare <Icon name="arrow" />
          </Link>
        </div>
      </div>
      <div className="home-foot">
        {isDraft ? <p className="text-ink-soft">Draft for clinical review</p> : <span />}
        {!event && (
          <Link href={`${guide}#${id}-numbers`} className="link-action no-underline! hover:underline!">
            How we calculate effectiveness
          </Link>
        )}
        <Link href={`${guide}#${id}-help`} className="link-action no-underline! hover:underline!">
          When to get help
        </Link>
      </div>

      <section id="pros" aria-labelledby="pros-title" data-ask-topic="benefits" className="home-pros">
        <h2 id="pros-title" className="title-section">
          Pros and cons of {the}
        </h2>
        <div className="mt-4 grid gap-x-14 gap-y-6 md:grid-cols-2">
          <Points kind="plus" title="What you might like" lines={like} />
          <Points kind="minus" title="What can be tricky" lines={tricky} />
        </div>
      </section>
      <section aria-labelledby="how-title" data-ask-topic="how" className="mt-10 max-w-[46rem]">
        <h2 id="how-title" className="title-section">
          How it works
        </h2>
        <p className="mt-2 text-[1.125rem]">
          <Terms text={how} />
        </p>
        <Link href={guide} className="link-action mt-2">
          Go deeper: the full guide to {the} <Icon name="arrow" />
        </Link>
      </section>
    </div>
  );
}

function Points({ kind, title, lines }: { kind: "plus" | "minus"; title: string; lines: string[] }) {
  return (
    <div>
      <h3 className="font-bold">{title}</h3>
      <ul className="mt-2 space-y-2.5">
        {lines.map((line) => (
          <li key={line} className="flex gap-3">
            <Icon name={kind} className={`mt-1 size-5 [stroke-width:2.500] ${kind === "plus" ? "text-action" : "text-[#a13f2d]"}`} />
            <span>
              <Terms text={line} />
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** For a build with no approved guides: the promise and the picture, and nothing that claims more. */
function Waiting() {
  return (
    <div className="home-top">
      <div className="home-words">
        <h1 className="title-display">Birth control, made&nbsp;clear.</h1>
        <p className="mt-4 max-w-[31rem] text-[1.0625rem] md:text-xl md:leading-8">See how each method works, compare two side by side and ask questions as you go.</p>
        <div className="mt-6 flex flex-wrap items-center gap-x-7 gap-y-2">
          <Link href="/birth-controls" className="btn btn-primary btn-big">
            See the methods <Icon name="arrow" />
          </Link>
          <Link href="/compare" className="link-action">
            Compare two methods
          </Link>
        </div>
      </div>
      <div className="home-figure">
        <HeroComposition />
      </div>
    </div>
  );
}
