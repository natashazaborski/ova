import Link from "next/link";
import { HeroComposition } from "@/components/hero-composition";
import { Icon } from "@/components/icons";

const INTENTS = [
  { text: "I’m considering birth control.", href: "/birth-controls?goal=considering" },
  { text: "I’m currently using birth control.", href: "/birth-controls?goal=using" },
  { text: "I want to compare my options.", href: "/compare" },
  { text: "I’m preparing for an appointment.", href: "/appointment" },
  { text: "I have a specific question.", href: "/search" },
  { text: "Other", href: "/explore" },
];

export default function Home() {
  return (
    <>
      <section className="overflow-x-clip">
        <div className="wrap grid items-center gap-x-10 pt-7 pb-8 md:grid-cols-[1.05fr_1fr] md:pt-12 md:pb-14 lg:pt-14">
          <div>
            <h1 className="font-display text-[min(2.75rem,16vw)] leading-[1.04] tracking-[-0.015em] md:text-[4rem] lg:text-[5rem] lg:leading-[1]">
              Birth control, made&nbsp;clear.
            </h1>
            <p className="mt-4 max-w-[30rem] text-[1.0625rem] md:mt-6 md:text-xl md:leading-8">
              See how each method works, compare the <span className="whitespace-nowrap">trade-offs</span> and ask questions as you go.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2 md:mt-9">
              <a href="#start" className="btn btn-primary">
                Find my options
              </a>
              <Link href="/compare" className="link-action">
                Compare methods
              </Link>
            </div>
          </div>
          <div className="mt-6 md:mt-0">
            <HeroComposition />
          </div>
        </div>
      </section>

      <section id="start" aria-labelledby="start-title" className="border-t border-rule bg-surface scroll-mt-(--header-height)!">
        <div className="wrap grid gap-x-10 gap-y-6 py-10 md:grid-cols-12 md:py-20">
          <div className="md:col-span-5">
            <h2 id="start-title" className="title-display">
              What brings you here today?
            </h2>
            <div className="mt-6 hidden flex-col items-start md:flex">
              <SkipLinks />
            </div>
          </div>
          <ul className="border-t border-rule md:col-span-7">
            {INTENTS.map(({ text, href }) => (
              <li key={text} className="border-b border-rule">
                <Link
                  href={href}
                  className="group -mx-[12px] flex min-h-16 items-center justify-between gap-4 rounded-control px-[12px] py-3 text-lg transition-colors hover:bg-learn active:bg-learn md:text-xl"
                >
                  {text}
                  <Icon name="arrow" className="size-6 text-action transition-transform duration-200 group-hover:translate-x-1" />
                </Link>
              </li>
            ))}
          </ul>
          <div className="flex flex-col items-start md:hidden">
            <SkipLinks />
          </div>
        </div>
      </section>
    </>
  );
}

function SkipLinks() {
  return (
    <>
      <Link href="/birth-controls" className="link-action">
        Skip this and browse all methods
      </Link>
      <Link href="/birth-controls/emergency" className="link-action">
        Go to emergency contraception
      </Link>
    </>
  );
}
