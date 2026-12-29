"use client";

import { useDeferredValue, useId, useMemo, useState, useSyncExternalStore, type RefObject } from "react";
import { clinic } from "@/lib/client/clinic";
import type { MethodId } from "@/lib/content/ids";
import type { Library } from "@/lib/content/schema";
import { buildSearchIndex, searchEntries } from "@/lib/content/search";
import { getCatalogue, getMethod } from "@/lib/content/selectors";
import { MethodArt } from "../art/method-art";
import { Icon } from "../icons";

const EXAMPLES: [MethodId, MethodId][] = [
  ["copper-iud", "hormonal-iud"],
  ["patch", "ring"],
];

/** Two taps to a comparison, one to a method. */
export function ClinicStart({ library, titleRef }: { library: Library; titleRef: RefObject<HTMLHeadingElement | null> }) {
  // False until the page can answer a tap, so an early one waits, not vanishes.
  const ready = useSyncExternalStore(() => () => {}, () => true, () => false);
  const [comparing, setComparing] = useState(false);
  const [first, setFirst] = useState<MethodId | null>(null);
  const name = (id: MethodId) => getMethod(library, id)!.displayDraft.title;
  const choose = (id: MethodId) => {
    if (!comparing) return clinic.begin([id]);
    if (first === id) return setFirst(null);
    if (first) return clinic.begin([first, id]);
    setFirst(id);
  };
  return (
    <fieldset disabled={!ready} className="clinic-page">
      <h1 ref={titleRef} tabIndex={-1} className="title-display outline-none">
        What would you like to show?
      </h1>
      <div className="mt-5 flex flex-wrap gap-3">
        <button type="button" aria-pressed={comparing} onClick={() => (setComparing(!comparing), setFirst(null))} className={`btn ${comparing ? "btn-primary" : "btn-quiet"}`}>
          <Icon name="swap" /> Compare two methods
        </button>
        {EXAMPLES.map(([a, b]) => (
          <button key={a} type="button" onClick={() => clinic.begin([a, b])} className="btn btn-primary">
            {name(a)} and {name(b)}
          </button>
        ))}
      </div>
      <p role="status" className="mt-4 min-h-[1.6em] font-medium text-action">
        {comparing && (first ? `${name(first)}, and…? Choose the second method.` : "Choose the first method.")}
      </p>
      <MethodPicker library={library} chosen={first ? [first] : []} onChoose={choose} />
    </fieldset>
  );
}

/** Finds methods and dictionary words. What is typed stays in this box. */
export function MethodPicker({ library, chosen, hide = [], onChoose }: { library: Library; chosen: MethodId[]; hide?: MethodId[]; onChoose: (id: MethodId) => void }) {
  const [query, setQuery] = useState("");
  const id = useId();
  const typed = useDeferredValue(query).trim();
  const index = useMemo(() => buildSearchIndex(library), [library]);
  const cards = useMemo(() => getCatalogue(library).filter((m) => !hide.includes(m.id)), [library, hide]);
  const found = typed ? searchEntries(index, typed) : [];
  const ids = found.flatMap((f) => (f.kind === "method" ? [f.id] : []));
  const words = found.filter((f) => f.kind === "term").slice(0, 3);
  const shown = typed ? cards.filter((c) => ids.includes(c.id)).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : cards;
  return (
    <div>
      <label htmlFor={id} className="sr-only">
        Find a method or a word
      </label>
      <div className="relative max-w-xl">
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-4 size-6 -translate-y-1/2 text-ink-soft" />
        <input id={id} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a method or a word" autoComplete="off" autoCorrect="off" spellCheck={false} className="min-h-[56px] w-full rounded-full border-[1.5px] border-control bg-surface pr-4 pl-13 text-[1.0625rem] placeholder:text-ink-soft" />
      </div>
      <p aria-live="polite" className="sr-only">
        {typed && `${shown.length} methods and ${words.length} words found`}
      </p>
      {typed && words.length > 0 && (
        <dl className="mt-4 space-y-2">
          {words.map((w) => (
            <div key={w.title} className="rounded-control bg-learn px-4 py-2">
              <dt className="font-semibold text-primary">{w.title}</dt>
              <dd>{w.summary}</dd>
            </div>
          ))}
        </dl>
      )}
      {typed && shown.length === 0 && words.length === 0 && <p className="mt-6">Nothing in Ova matches that. Try a method name, or one word.</p>}
      <ul className="clinic-grid mt-5" aria-label="Methods">
        {shown.map((m) => (
          <li key={m.id}>
            <button type="button" data-method={m.id} aria-pressed={chosen.length ? chosen.includes(m.id) : undefined} onClick={() => onChoose(m.id)} className={`group flex size-full min-h-[56px] flex-col items-center rounded-card border-2 px-3 pt-3 pb-4 text-center leading-tight font-semibold transition-colors ${chosen.includes(m.id) ? "border-action bg-action/10" : "border-transparent hover:bg-surface"}`}>
              <MethodArt id={m.id} className="w-full max-w-[11rem]" />
              <span className="mt-1">{m.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
