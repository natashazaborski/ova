import Link from "next/link";
import type { Cell, Comparison, ComparisonRow } from "@/lib/content/comparison";
import { compareHref } from "@/lib/content/ids";
import type { MethodCard } from "@/lib/content/selectors";
import { MethodArt } from "./art/method-art";
import { CareLinks } from "./care-links";
import { CompareMemory, GuideLink } from "./compare-memory";
import { Icon } from "./icons";
import { MeasureList } from "./measure-list";
import { Conditions, RichText, WarningList } from "./rich-text";

export function ComparisonView({ comparison, row }: { comparison: Comparison; row?: string }) {
  const { a, b, eventOnly, rows } = comparison;
  const pair = `${a.id}+${b.id}`;
  const guideHref = (method: MethodCard, r?: ComparisonRow) =>
    `/birth-controls/${method.id}?a=${a.id}&b=${b.id}${r ? `&row=${r.id}#${method.id}-${r.guideSection}` : ""}`;
  const swapHref = compareHref(b.id, a.id);

  return (
    <CompareMemory pair={pair} row={row}>
      <h1 className="title-display mt-4 max-w-4xl">
        {a.title} and {b.title}
      </h1>
      <div className="mt-2 flex flex-wrap gap-x-6">
        <Link href="/compare" className="link-action">
          Start over
        </Link>
        <Link href={swapHref} replace scroll={false} className="link-action">
          <Icon name="swap" className="size-4" /> Swap sides
        </Link>
      </div>

      <div className="mt-5 grid grid-cols-2 gap-x-3 md:gap-x-10">
        {([a, b] as const).map((m, i) => (
          <div key={m.id}>
            <MethodArt id={m.id} className="aspect-[6/5] rounded-card md:aspect-[16/9]" />
            <Link href={`${compareHref(a.id, b.id)}&change=${i === 0 ? "a" : "b"}`} className="link-action mt-1 leading-6">
              Change<span className="sr-only"> {m.title}</span>
            </Link>
          </div>
        ))}
      </div>

      {/* Names stay in view for the whole comparison. */}
      <div aria-hidden="true" className="sticky top-(--header-height) z-10 -mx-[16px] border-b border-rule bg-canvas px-[16px] md:mx-0 md:px-0">
        <div className="grid grid-cols-2 gap-x-3 py-2.5 md:gap-x-10">
          {[a, b].map((m) => (
            <p key={m.id} className="font-heading text-[0.9375rem] leading-5 font-bold text-primary md:text-xl md:leading-7">
              {m.title}
            </p>
          ))}
        </div>
      </div>

      {eventOnly && (
        <div className="mt-8 rounded-card bg-learn p-5 md:p-7">
          <h2 className="title-section">These two have different purposes</h2>
          <p className="mt-2 max-w-3xl">
            {eventOnly.title}: {eventOnly.summary} Yearly pregnancy figures are left out here because they do not compare.
          </p>
          <GuideLink pair={pair} focusKey="event-guide" href={guideHref(eventOnly)} className="btn btn-primary mt-4">
            Open {eventOnly.title}
          </GuideLink>
          <p className="mt-6 font-semibold text-primary">Need care or advice now?</p>
          <CareLinks />
        </div>
      )}

      {rows.map((r) => {
        const key = `${pair}-${r.id}`;
        return (
          <section key={r.id} aria-labelledby={key} className="border-b border-rule py-7 md:py-9">
            <h2 id={key} data-return-key={r.id} tabIndex={-1} className="font-heading text-xl leading-7 font-semibold">
              {r.title}
            </h2>
            {r.note && <p className="text-[0.9375rem] text-ink-soft">{r.note}</p>}
            {r.shared && (
              <div className="mt-4 max-w-3xl">
                <h3 className="kicker">Both methods</h3>
                <RichText markdown={r.shared} className="mt-1" />
              </div>
            )}
            <div className="mt-4 grid gap-x-10 gap-y-6 md:grid-cols-2">
              {([[a, r.a], [b, r.b]] as const).map(([m, cell]) => (
                <div key={m.id}>
                  <h3 className="mb-1.5 font-semibold text-action md:sr-only">{m.title}</h3>
                  <CellContent cell={cell} rowId={r.id} />
                </div>
              ))}
            </div>
            <p className="mt-4 flex flex-wrap items-center gap-x-5 text-[0.9375rem]">
              <span className="text-ink-soft">In the guide:</span>
              {[a, b].map((m) => (
                <GuideLink key={m.id} pair={pair} focusKey={`${r.id}:${m.id}`} href={guideHref(m, r)} label={`${m.title}, ${r.title}`} className="link-action">
                  {m.title}
                </GuideLink>
              ))}
            </p>
          </section>
        );
      })}

      <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Link href="/appointment" className="btn btn-primary">
          Save questions for a visit
        </Link>
        <Link href="/compare" className="link-action">
          Compare other methods
        </Link>
      </div>
    </CompareMemory>
  );
}

function CellContent({ cell, rowId }: { cell: Cell; rowId: string }) {
  if (cell.kind === "missing") return <p className="text-ink-soft italic">Not in this draft</p>;
  if (cell.kind === "measures") return <MeasureList measures={cell.measures} />;
  if (rowId === "know") return <WarningList markdown={cell.markdown} />;
  if (rowId === "check") return <Conditions markdown={cell.markdown} />;
  return <RichText markdown={cell.markdown} />;
}
