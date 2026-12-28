"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { compareHref } from "@/lib/content/ids";
import { resolvePair } from "@/lib/content/pair";
import { Icon } from "./icons";

type Entry = { id: string; label: string };

const SAFE = /^[a-z0-9-]+$/;

/** Rebuilds the exact comparison a reader came from, topic and all. */
function useComparisonHref() {
  const params = useSearchParams();
  const { a, b } = resolvePair(params.get("a"), params.get("b"));
  if (!a || !b) return null;
  const extra = ["topic", "show", "mode", "who", "how", "row"]
    .map((key) => [key, params.get(key)] as const)
    .filter(([, value]) => value && SAFE.test(value))
    .map(([key, value]) => `&${key}=${value}`);
  return compareHref(a, b) + extra.join("");
}

export function GuideBarFromUrl(props: { sections: Entry[] }) {
  return <GuideBar {...props} back={useComparisonHref()} />;
}

/** One slim bar: the way back, and where you are. Scrolling only moves the marker. */
export function GuideBar({ sections, back = null }: { sections: Entry[]; back?: string | null }) {
  const [current, setCurrent] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      let found: string | null = null;
      for (const { id } of sections) {
        const top = document.getElementById(id)?.getBoundingClientRect().top;
        if (top !== undefined && top < window.innerHeight * 0.4) found = id;
      }
      setCurrent(found);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
    };
  }, [sections]);

  // Keep the marker visible inside the bar. This never moves the page.
  useEffect(() => {
    const item = list.current?.querySelector<HTMLElement>("[aria-current]");
    if (item && list.current) list.current.scrollLeft = item.offsetLeft - list.current.clientWidth / 2 + item.clientWidth / 2;
  }, [current]);

  return (
    <div data-print="hide" className="sticky top-(--header-height) z-20 border-b border-rule bg-canvas">
      <div className="flex items-stretch">
        {back && (
          <Link href={back} scroll={false} className="flex min-h-[48px] shrink-0 items-center gap-2 bg-primary px-4 text-[0.9375rem] leading-tight font-semibold text-white hover:bg-primary-hover md:px-6">
            <Icon name="back" />
            <span className="max-sm:sr-only">Back to comparison</span>
          </Link>
        )}
        <nav aria-label="In this guide" className="min-w-0 flex-1">
          <ul ref={list} className="relative flex overflow-x-auto px-[8px] [scrollbar-width:none] md:px-[16px] lg:justify-center">
            {sections.map(({ id, label }) => (
              <li key={id} className="shrink-0">
                <a
                  href={`#${id}`}
                  aria-current={current === id ? "location" : undefined}
                  className={`flex min-h-[48px] items-center border-b-2 px-3 text-[0.9375rem] whitespace-nowrap transition-colors -outline-offset-4! ${current === id ? "border-action font-semibold text-primary" : "border-transparent text-ink-soft hover:text-primary"}`}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
