"use client";

import Link from "next/link";
import { useState } from "react";
import { CHOICE } from "@/lib/choice-style";
import { AskHere } from "./ask/ask-here";
import { useAsk } from "./ask/ask-provider";
import { HeroComposition, type HeroObject } from "./hero-composition";

const INTENTS: { text: string; href: string; lit: HeroObject[] }[] = [
  { text: "I’m considering birth control.", href: "/birth-controls?goal=considering", lit: ["pack", "ring", "iud"] },
  { text: "I’m currently using birth control.", href: "/birth-controls?goal=using", lit: ["pack"] },
  { text: "I want to compare my options.", href: "/compare", lit: ["ring", "iud"] },
  { text: "I’m preparing for an appointment.", href: "/appointment", lit: ["iud"] },
  { text: "I have a specific question.", href: "/search", lit: ["ring"] },
  { text: "Other", href: "/explore", lit: ["pack", "ring", "iud"] },
];

/**
 * Copy, objects, choices. On wide screens the objects stay beside the reader
 * and become the picker's illustration. The buttons move only with the page.
 */
export function HomeExperience() {
  const { open } = useAsk();
  const [lit, setLit] = useState<HeroObject[] | null>(null);

  return (
    <div className="overflow-x-clip lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.12fr)]">
      <section className="px-[16px] pt-8 md:px-[24px] md:pt-14 lg:col-start-1 lg:flex lg:min-h-[calc(100dvh-var(--header-height)-7.5rem)] lg:flex-col lg:justify-center lg:pt-0 lg:pl-[max(24px,calc((100vw-1152px)/2))]">
        <h1 className="font-display text-[min(3.5rem,15.5vw)] leading-[0.98] tracking-[-0.02em] md:text-[5rem] lg:text-[clamp(4.5rem,6.9vw,7rem)]">
          Birth control, made&nbsp;clear.
        </h1>
        <p className="mt-4 max-w-[31rem] text-[1.0625rem] md:mt-7 md:text-xl md:leading-8">
          See how each method works, compare the <span className="whitespace-nowrap">trade-offs</span> and ask questions as you go.
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-1 md:mt-9">
          <a href="#start" className="btn btn-primary">
            Find my options
          </a>
          <Link href="/compare" className="link-action">
            Compare methods
          </Link>
        </div>
      </section>

      <div className="px-[16px] pt-3 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:px-0">
        <div className="mx-auto max-w-[34rem] lg:sticky lg:top-(--header-height) lg:flex lg:h-[calc(100dvh-var(--header-height))] lg:max-w-[52rem] lg:items-center lg:pr-[max(24px,calc((100vw-1300px)/2))]">
          <HeroComposition lit={lit} />
        </div>
      </div>

      <section
        id="start"
        aria-labelledby="start-title"
        className="scroll-mt-(--header-height)! px-[16px] pt-7 pb-10 md:px-[24px] lg:col-start-1 lg:row-start-2 lg:flex lg:min-h-[calc(100dvh-var(--header-height))] lg:flex-col lg:justify-center lg:py-10 lg:pl-[max(24px,calc((100vw-1152px)/2))]"
      >
        <h2 id="start-title" className="title-display">
          What brings you here today?
        </h2>
        <ul className="mt-6 flex flex-wrap gap-2.5 md:gap-3" onMouseLeave={() => setLit(null)}>
          {INTENTS.map(({ text, href, lit: objects }) => (
            <li key={text}>
              <Link
                href={href}
                // The question box opens right here. Without scripts, the link still goes to search.
                onClick={(e) => {
                  if (href !== "/search" || e.metaKey || e.ctrlKey || e.shiftKey) return;
                  e.preventDefault();
                  open({ slotId: "home", trigger: e.currentTarget });
                }}
                onMouseEnter={() => setLit(objects)} onFocus={() => setLit(objects)} onBlur={() => setLit(null)} className={CHOICE}>
                {text}
              </Link>
            </li>
          ))}
        </ul>
        <AskHere id="home" topic={null} label="anything in Ova" className="mt-3 [&>button]:hidden" />
        <div className="mt-6 flex flex-wrap gap-x-7">
          <Link href="/birth-controls" className="link-action">
            Browse all methods
          </Link>
          <Link href="/birth-controls/emergency" className="link-action">
            Emergency contraception
          </Link>
        </div>
      </section>
    </div>
  );
}
