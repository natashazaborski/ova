"use client";

import { useState } from "react";
import type { TermEntry } from "@/lib/content/plain";
import type { GlossaryTerm } from "@/lib/content/schema";

const title = (id: string) => id[0].toUpperCase() + id.slice(1);

/** Every word in plain English, in order, with one switch for the scientific wording. */
export function GlossaryList({ terms, plain }: { terms: GlossaryTerm[]; plain: TermEntry[] | null }) {
  const [scientific, setScientific] = useState(false);
  const list = plain
    ? plain.map((t) => ({ name: title(t.id), text: [t.whatItIs, t.whatItDoes].filter(Boolean).join(" "), science: t.scientific })).sort((a, b) => a.name.localeCompare(b.name))
    : terms.map((t) => ({ name: title(t.term), text: t.simple, science: t.scientific as string | null }));
  return (
    <div>
      <button type="button" aria-expanded={scientific} onClick={() => setScientific((s) => !s)} className="link-action no-underline! hover:underline!">
        {scientific ? "Hide the science −" : "See the science +"}
      </button>
      <dl className="mt-4 gap-x-14 md:columns-2 lg:columns-3">
        {list.map((t) => (
          <div key={t.name} className="mb-5 break-inside-avoid">
            <dt className="font-bold text-primary">{t.name}</dt>
            <dd>{t.text}</dd>
            {scientific && t.science && <dd className="mt-1 text-[0.9375rem] text-ink-soft">{t.science}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
