"use client";

import { useMemo } from "react";
import { clinic } from "@/lib/client/clinic";
import { buildComparison } from "@/lib/content/comparison";
import type { Effects } from "@/lib/content/effectiveness";
import type { MethodId } from "@/lib/content/ids";
import type { Library } from "@/lib/content/schema";
import { getMethod } from "@/lib/content/selectors";
import { MethodArt } from "../art/method-art";
import { CellContent } from "../compare/compare-details";
import { RichText } from "../rich-text";
import { MethodPicker } from "./clinic-start";

/** What people ask about first comes first. */
const ORDER = ["benefits", "trade-offs", "hormones", "typical-use", "long-term", "cycle", "sti", "know", "check", "what", "how"];

export function ClinicCompare({ library, effects, ids }: { library: Library; effects: Effects; ids: MethodId[] }) {
  const comparison = useMemo(() => (ids.length === 2 ? buildComparison(library, ids[0], ids[1], effects) : null), [library, effects, ids]);
  if (!comparison)
    return (
      <div className="clinic-page">
        <h1 className="title-display">Compare {getMethod(library, ids[0])!.displayDraft.title} with…</h1>
        <div className="mt-6">
          <MethodPicker library={library} chosen={[]} hide={ids} onChoose={(id) => clinic.begin([ids[0], id], "compare")} />
        </div>
      </div>
    );
  const { a, b, eventOnly } = comparison;
  const rows = [...comparison.rows].sort((x, y) => ORDER.indexOf(x.id) - ORDER.indexOf(y.id));
  return (
    <div className="clinic-page" data-clinic-pair={`${a.id}+${b.id}`}>
      <h1 className="sr-only">
        {a.title} and {b.title}, compared
      </h1>
      <div className="clinic-heads" aria-hidden="true">
        {[a, b].map((m) => (
          <div key={m.id} className="flex items-center gap-3">
            <MethodArt id={m.id} className="clinic-head-art w-20 shrink-0" />
            <span className="font-display text-[min(2rem,5.4vw)] leading-[1.05] text-primary">{m.title}</span>
          </div>
        ))}
      </div>
      {eventOnly && (
        <p className="mt-5 border-l-[4px] border-warning pl-4 text-lg">
          <span className="font-semibold">These two have different purposes.</span> {eventOnly.title}: {eventOnly.summary} Yearly pregnancy figures are left out here because they do not compare.
        </p>
      )}
      {rows.map((r) => (
        <section key={r.id} data-clinic-row={r.id} aria-label={r.title} className="border-t border-rule py-5 first-of-type:border-0">
          <h2 className="text-lg font-semibold text-action">
            {r.title}
            {r.note && <span className="ml-2 text-base font-normal text-ink-soft">{r.note}</span>}
          </h2>
          {r.shared && (
            <div className="mt-2">
              <h3 className="font-semibold">Both methods</h3>
              <RichText markdown={r.shared} />
            </div>
          )}
          <div className="mt-2 grid gap-x-10 gap-y-4 md:grid-cols-2">
            {([[a, r.a], [b, r.b]] as const).map(([m, cell]) => (
              <div key={m.id}>
                <h3 className="clinic-cell-name font-semibold">{m.title}</h3>
                <CellContent cell={cell} rowId={r.id} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
