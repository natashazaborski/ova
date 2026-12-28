"use client";

import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import type { MethodCard } from "@/lib/content/selectors";
import { Icon } from "./icons";
import { Shelf } from "./shelf";

/** The illustrated catalogue. Every object opens its guide. */
export function MethodBrowser({ methods }: { methods: MethodCard[] }) {
  const [query, setQuery] = useState("");
  const inputId = useId();
  const filter = useDeferredValue(query).trim().toLowerCase();
  const shown = methods.filter((m) => `${m.title} ${m.summary} ${m.hormones}`.toLowerCase().includes(filter));

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-0 flex-[1_1_10rem] sm:max-w-sm">
          <label htmlFor={inputId} className="sr-only">
            Search methods by name
          </label>
          <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-soft" />
          <input
            id={inputId}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            autoComplete="off"
            className="min-h-12 w-full rounded-full border-[1.5px] border-control bg-surface pr-4 pl-12 text-[1.0625rem] placeholder:text-ink-soft"
          />
        </div>
        <Link href="/compare" className="btn btn-primary">
          Compare two
        </Link>
      </div>
      <p aria-live="polite" className="sr-only">
        {filter && `${shown.length} methods found`}
      </p>
      {shown.length === 0 ? (
        <div className="py-12">
          <p className="text-lg">No method matches “{query}”.</p>
          <button type="button" onClick={() => setQuery("")} className="link-action">
            Show all methods
          </button>
        </div>
      ) : (
        <div className="mt-6 md:mt-10">
          <Shelf
            methods={shown}
            renderItem={(m, object) => (
              <Link href={`/birth-controls/${m.id}`} className="group block rounded-card hover:[&>span]:underline">
                {object}
              </Link>
            )}
          />
        </div>
      )}
    </div>
  );
}
