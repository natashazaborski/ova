"use client";

import Link from "next/link";
import { useDeferredValue, useId, useState } from "react";
import { choose, countChosen, startSelection } from "@/lib/compare-selection";
import type { MethodCard } from "@/lib/content/selectors";
import { MethodArt } from "./art/method-art";
import { Icon } from "./icons";
import { SelectionTray } from "./selection-tray";

const GROUPS = [
  { title: "Emergency contraception", ids: ["emergency"] },
  { title: "Permanent option", ids: ["permanent"] },
];

/** The illustrated catalogue. A tile opens a guide; its button compares. */
export function MethodBrowser({ methods }: { methods: MethodCard[] }) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(() => startSelection(null, null));
  const inputId = useId();
  const filter = useDeferredValue(query).trim().toLowerCase();
  const shown = methods.filter((m) => `${m.title} ${m.summary} ${m.hormones}`.toLowerCase().includes(filter));
  const special = GROUPS.map((g) => ({ ...g, methods: shown.filter((m) => g.ids.includes(m.id)) }));
  const ongoing = shown.filter((m) => !GROUPS.some((g) => g.ids.includes(m.id)));
  const find = (id: string | null) => methods.find((m) => m.id === id) ?? null;

  const tile = (m: MethodCard) => {
    const picked = selection.a === m.id || selection.b === m.id;
    const full = countChosen(selection) === 2 && !picked;
    return (
      <li key={m.id} className="flex flex-col">
        <Link href={`/birth-controls/${m.id}`} className="group block rounded-card">
          <MethodArt id={m.id} className="aspect-[5/4] rounded-card" />
          <h3 className="mt-3 font-heading text-[1.0625rem] leading-6 font-semibold group-hover:underline md:text-lg">{m.title}</h3>
        </Link>
        <button
          type="button"
          aria-pressed={picked}
          disabled={full}
          onClick={() => setSelection((s) => choose(s, m.id))}
          className={`-ml-[8px] inline-flex min-h-11 items-center gap-[6px] self-start rounded-full px-[8px] text-[min(0.9375rem,6.5vw)] font-semibold disabled:text-ink-soft ${picked ? "bg-selected pr-[12px] text-primary" : "text-action enabled:hover:underline"}`}
        >
          <Icon name={picked ? "check" : "plus"} className="size-4" />
          {picked ? "Added" : "Compare"}
          <span className="sr-only">: {m.title}</span>
        </button>
      </li>
    );
  };

  return (
    <div>
      <div className="relative max-w-xl">
        <label htmlFor={inputId} className="sr-only">
          Search methods by name
        </label>
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-ink-soft" />
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search methods"
          autoComplete="off"
          className="min-h-12 w-full rounded-full border-[1.5px] border-control bg-surface pr-4 pl-12 text-[1.0625rem] placeholder:text-ink-soft"
        />
      </div>
      <p aria-live="polite" className="sr-only">
        {filter && `${shown.length} methods found`}
      </p>

      {shown.length === 0 && (
        <div className="py-12">
          <p className="text-lg">No method matches “{query}”.</p>
          <button type="button" onClick={() => setQuery("")} className="link-action">
            Show all methods
          </button>
        </div>
      )}
      {ongoing.length > 0 && (
        <ul aria-label="Methods" className="mt-8 grid grid-cols-2 gap-x-4 gap-y-7 md:grid-cols-3 md:gap-x-6 md:gap-y-10 lg:grid-cols-4">
          {ongoing.map(tile)}
        </ul>
      )}
      <div className="grid grid-cols-2 gap-x-4 md:grid-cols-3 md:gap-x-6 lg:grid-cols-4">
        {special.map(
          (g) =>
            g.methods.length > 0 && (
              <section key={g.title} className="mt-12 flex flex-col">
                <h2 className="mb-4 flex flex-1 items-end border-t border-rule pt-4 font-heading text-lg leading-6 font-semibold">{g.title}</h2>
                <ul>{g.methods.map(tile)}</ul>
              </section>
            ),
        )}
      </div>
      <SelectionTray a={find(selection.a)} b={find(selection.b)} onRemove={(m) => setSelection((s) => choose(s, m.id))} />
    </div>
  );
}
