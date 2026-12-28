"use client";

import { useState } from "react";
import type { GlossaryTerm } from "@/lib/content/schema";

/** A readable dictionary with one switch for the scientific wording. */
export function GlossaryList({ terms }: { terms: GlossaryTerm[] }) {
  const [scientific, setScientific] = useState(false);
  return (
    <div>
      <button type="button" aria-pressed={scientific} onClick={() => setScientific((s) => !s)} className={`btn ${scientific ? "btn-primary" : "btn-quiet"}`}>
        {scientific ? "Hide scientific wording" : "Show scientific wording"}
      </button>
      <dl className="mt-8 gap-x-14 md:columns-2 lg:columns-3">
        {terms.map((t) => (
          <div key={t.term} className="mb-6 break-inside-avoid">
            <dt className="font-semibold text-primary">{t.term}</dt>
            <dd>{t.simple}</dd>
            {scientific && <dd className="mt-1 text-[0.9375rem] text-ink-soft">{t.scientific}</dd>}
          </div>
        ))}
      </dl>
    </div>
  );
}
