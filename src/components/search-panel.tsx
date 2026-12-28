"use client";

import Link from "next/link";
import { useDeferredValue, useEffect, useId, useRef, useState } from "react";
import { searchEntries, type SearchEntry } from "@/lib/content/search";
import { MethodArt } from "./art/method-art";
import { Icon } from "./icons";

/** Searches titles and glossary in the browser. Nothing typed leaves it. */
export function SearchPanel({ entries, focusOnOpen = false }: { entries: SearchEntry[]; focusOnOpen?: boolean }) {
  const [query, setQuery] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const deferred = useDeferredValue(query);
  const results = searchEntries(entries, deferred).slice(0, 12);

  useEffect(() => {
    if (focusOnOpen) input.current?.focus({ preventScroll: true });
  }, [focusOnOpen]);

  return (
    <div>
      <label htmlFor={id} className="font-semibold text-primary">
        Search Ova
      </label>
      <div className="relative mt-2">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-ink-soft" />
        <input
          ref={input}
          id={id}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
          enterKeyHint="search"
          aria-describedby={`${id}-hint`}
          className="min-h-14 w-full rounded-control border-[1.5px] border-control bg-surface pr-4 pl-13 text-lg"
        />
      </div>
      <p id={`${id}-hint`} className="mt-2 text-[0.9375rem] text-ink-soft">
        Finds methods and definitions. What you type stays on this page.
      </p>
      <p aria-live="polite" className="sr-only">
        {deferred.trim() && `${results.length} results`}
      </p>

      {deferred.trim() && results.length === 0 && (
        <p className="mt-8 text-lg">
          Nothing in Ova matches “{deferred.trim()}”. Try one word, such as a method name, or ask your clinic or a pharmacist.
        </p>
      )}
      {results.length > 0 && (
        <ul aria-label="Results" className="mt-8 border-t border-rule">
          {results.map((r) => (
            <li key={`${r.kind}-${r.title}`} className="border-b border-rule">
              {r.kind === "term" ? (
                <div className="py-4">
                  <p className="font-semibold text-primary">{r.title}</p>
                  <p>{r.summary}</p>
                  <p className="mt-1 text-[0.9375rem] text-ink-soft">
                    <span className="font-semibold">Scientific:</span> {r.extra}
                  </p>
                </div>
              ) : (
                <Link href={r.kind === "method" ? `/birth-controls/${r.id}` : r.href} className="group flex items-center gap-4 py-4">
                  {r.kind === "method" && <MethodArt id={r.id} className="h-16 w-20 shrink-0 rounded-control" />}
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-primary group-hover:underline">{r.title}</span>
                    <span className="block">{r.summary}</span>
                  </span>
                  <Icon name="arrow" className="text-action" />
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
