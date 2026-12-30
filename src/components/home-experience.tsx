"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import type { MethodId } from "@/lib/content/ids";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { CHOICE } from "@/lib/choice-style";
import { AskPage } from "./ask/ask-here";
import { useAsk } from "./ask/ask-provider";
import { ExplainerFigure } from "./explainer/explainer-figure";
import { useExplainer } from "./explainer/use-explainer";
import { HeroComposition } from "./hero-composition";
import { Icon } from "./icons";
import { Terms } from "./terms/terms";

export type HomeMethod = { id: MethodId; title: string; summary: string; the: string; explainer: ExplainerContent };

const INTENTS = [
  { text: "I’m thinking about birth control", href: "/birth-controls?goal=considering" },
  { text: "I use birth control now", href: "/birth-controls?goal=using" },
  { text: "I want to compare two methods", href: "/compare" },
  { text: "I have an appointment coming up", href: "/appointment" },
  { text: "I have a question", href: "/search" },
  { text: "Something else", href: "/explore" },
];

/** A short invitation beside a real, playable example. Pick a method and both change together. */
export function HomeExperience({ methods, isDraft }: { methods: HomeMethod[]; isDraft: boolean }) {
  const { open } = useAsk();
  return (
    <div className="wrap">
      <AskPage kind="other" methods={[]} back="Back to the page" />
      {methods.length > 0 ? <Example methods={methods} isDraft={isDraft} /> : <Waiting />}
      <section id="start" aria-labelledby="start-title" className="mt-12 border-t border-rule pt-8 md:mt-14">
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
      </section>
    </div>
  );
}

const Title = () => (
  <h1 className="font-heading text-[min(2.75rem,12vw)] leading-[1.02] font-medium tracking-[-0.035em] [word-spacing:.05em] md:text-[clamp(3rem,5.2vw,4.5rem)]">
    Birth control, made&nbsp;clear.
  </h1>
);

function Example({ methods, isDraft }: { methods: HomeMethod[]; isDraft: boolean }) {
  const [id, setId] = useState<MethodId>(() => (methods.some((m) => m.id === "patch") ? "patch" : methods[0].id));
  const method = methods.find((m) => m.id === id)!;
  const all = useMemo(() => methods.map((m) => m.explainer), [methods]);
  const player = useExplainer(all, methods.find((m) => m.id === "patch")?.explainer.id);
  if (!player) return null;
  const choose = (next: MethodId) => {
    setId(next);
    player.open(methods.find((m) => m.id === next)!.explainer.id);
  };
  return (
    <div className="home-top" data-home-method={id}>
      <div className="home-words">
        <Title />
        <p className="mt-3 text-[1.0625rem] md:text-xl md:leading-8">Pick a method and watch how it works.</p>
        <label htmlFor="home-method" className="sr-only">
          Method to watch
        </label>
        <div className="relative mt-3 md:hidden">
          <select id="home-method" value={id} onChange={(e) => choose(e.target.value as MethodId)} className="min-h-[48px] w-full appearance-none rounded-full border-[1.5px] border-control bg-surface pr-11 pl-5 font-semibold text-primary">
            {methods.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>
          <Icon name="chevron" className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2" />
        </div>
        <div role="group" aria-label="Method to watch" className="mt-6 hidden flex-wrap gap-2 md:flex">
          {methods.map((m) => (
            <button key={m.id} type="button" aria-pressed={m.id === id} onClick={() => choose(m.id)} className={`min-h-[44px] rounded-full border-[1.5px] px-4 text-[0.9375rem] font-semibold transition-colors ${m.id === id ? "border-primary bg-primary text-white" : "border-control/60 text-primary hover:bg-selected"}`}>
              {m.title}
            </button>
          ))}
        </div>
      </div>
      <div className="home-figure">
        <ExplainerFigure player={player} kicker={isDraft ? "Example · Draft for clinical review" : "Example"} isDraft={isDraft} />
      </div>
      <div className="home-more" aria-live="polite" data-ask-method={id}>
        <p className="max-w-[34rem]">
          <span className="font-bold text-primary">{method.title}.</span> <Terms key={id} text={method.summary} />
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-7 gap-y-2">
          <Link href={`/birth-controls/${id}`} className="btn btn-primary btn-big">
            More about {method.the} <Icon name="arrow" />
          </Link>
          <Link href="/compare" className="link-action no-underline! hover:underline!">
            Compare two methods
          </Link>
        </div>
      </div>
    </div>
  );
}

/** For a build with no approved guides: the promise and the picture, and nothing that claims more. */
function Waiting() {
  return (
    <div className="home-top">
      <div className="home-words">
        <Title />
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
