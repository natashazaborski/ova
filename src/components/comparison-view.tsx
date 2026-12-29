import Link from "next/link";
import type { ReactNode } from "react";
import type { Cell, Comparison } from "@/lib/content/comparison";
import type { TopicId } from "@/lib/ask/types";
import { AskHere } from "./ask/ask-here";
import { CareLinks } from "./care-links";
import { CompareExperience, type CompareSide } from "./compare-experience";
import { MeasureList } from "./measure-list";
import { Conditions, RichText, WarningList } from "./rich-text";

/** What a question from each row is about. */
const ROW_TOPIC: Record<string, TopicId> = { what: "what", hormones: "hormones", "typical-use": "effectiveness", "long-term": "effectiveness", cycle: "periods", sti: "sti", how: "how", know: "sideEffects", check: "eligibility" };

/** Shown beside the objects or on the stage, so not repeated in the rows. */
const SHOWN_ABOVE = new Set(["benefits", "trade-offs"]);

export function ComparisonView({ comparison, sides, isDraft, badge, ...place }: { comparison: Comparison; sides: [CompareSide, CompareSide]; isDraft: boolean; badge: ReactNode; topic?: string; show?: string; mode?: string; who?: string; how?: string; row?: string }) {
  const { a, b, eventOnly } = comparison;
  const rows = comparison.rows.filter((r) => !SHOWN_ABOVE.has(r.id));
  const pair = `${a.id}-${b.id}`;

  const notice = eventOnly && (
    <div className="wrap">
      <div className="mx-auto max-w-3xl border-l-[3px] border-warning py-1 pl-5">
        <h2 className="title-section">These two have different purposes</h2>
        <p className="mt-2">
          {eventOnly.title}: {eventOnly.summary} Yearly pregnancy figures are left out here because they do not compare.
        </p>
        <p className="mt-4 font-semibold text-primary">Need care or advice now?</p>
        <CareLinks />
      </div>
    </div>
  );

  return (
    <CompareExperience {...place} a={sides[0]} b={sides[1]} isDraft={isDraft} badge={badge} notice={notice} rowSections={Object.fromEntries(rows.map((r) => [r.id, r.guideSection]))}>
      <div className="wrap pt-14 md:pt-20">
        {rows.map((r) => (
          <section key={r.id} data-row={r.id} data-ask-topic={ROW_TOPIC[r.id]} aria-labelledby={`${pair}-${r.id}`} className="mb-12 md:mb-16 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)] lg:gap-x-10">
            <div className="mb-4 lg:mb-0">
              <h2 id={`${pair}-${r.id}`} data-return-key={r.id} tabIndex={-1} className="text-lg leading-snug font-semibold text-action! outline-none lg:sticky lg:top-[calc(var(--header-height)+80px)]">
                {r.title}
                {r.note && <span className="block text-[0.9375rem] leading-snug font-normal text-ink-soft">{r.note}</span>}
              </h2>
            </div>
            <div>
              {r.shared && (
                <div className="mb-6 max-w-3xl">
                  <h3 className="mb-1 font-semibold">Both methods</h3>
                  <RichText markdown={r.shared} />
                </div>
              )}
              <div className="grid gap-x-12 gap-y-7 md:grid-cols-2">
                {([[a, r.a], [b, r.b]] as const).map(([m, cell]) => (
                  <div key={m.id} data-ask-method={m.id}>
                    <h3 className="mb-1 font-semibold">{m.title}</h3>
                    <CellContent cell={cell} rowId={r.id} />
                  </div>
                ))}
              </div>
              <AskHere id={`${pair}-ask-${r.id}`} topic={ROW_TOPIC[r.id] ?? null} label={r.title} className="mt-3" />
            </div>
          </section>
        ))}
        <div className="flex flex-wrap items-center justify-center gap-x-7 gap-y-3">
          <Link href="/appointment" className="btn btn-primary">
            Save questions for a visit
          </Link>
          <Link href="/compare" className="link-action">
            Compare other methods
          </Link>
        </div>
      </div>
    </CompareExperience>
  );
}

export function CellContent({ cell, rowId }: { cell: Cell; rowId: string }) {
  if (cell.kind === "missing") return <p className="text-ink-soft italic">Not in this draft</p>;
  if (cell.kind === "measures") return <MeasureList measures={cell.measures} />;
  if (rowId === "know") return <WarningList markdown={cell.markdown} />;
  if (rowId === "check") return <Conditions markdown={cell.markdown} />;
  return <RichText markdown={cell.markdown} />;
}
