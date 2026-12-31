"use client";

import { useEffect, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { Cell, Comparison, ComparisonRow } from "@/lib/content/comparison";
import { peopleLine } from "@/lib/content/effectiveness";
import type { TopicId } from "@/lib/ask/types";
import { CareLinks } from "../care-links";
import { Icon } from "../icons";
import { EffectNumbers } from "../effectiveness";
import { MeasureList } from "../measure-list";
import { Conditions, RichText, WarningList } from "../rich-text";
import { OPEN_SCIENCE } from "../visual/open-science";
import { WarningSigns } from "../warning-signs";

/** What a question from each row is about. */
const ROW_TOPIC: Record<string, TopicId> = { what: "what", benefits: "benefits", "trade-offs": "tradeoffs", hormones: "hormones", "typical-use": "effectiveness", "long-term": "effectiveness", cycle: "periods", sti: "sti", how: "how", know: "sideEffects", check: "eligibility" };
const TITLES: Record<string, string> = { know: "Side effects and risks", sti: "Protection from STIs" };
/** Safety and results are always open. The rest of the full guides is behind one switch. */
const OPEN = ["know", "check", "typical-use", "long-term", "sti"];

/** The professional wording for both methods, row by row, with safety first. */
export function CompareDetails({ comparison, emergency, titles }: { comparison: Comparison; emergency: string; titles: Record<string, string> }) {
  const [science, setScience] = useState(false);
  useEffect(() => {
    const show = () => flushSync(() => setScience(true));
    document.addEventListener(OPEN_SCIENCE, show);
    return () => document.removeEventListener(OPEN_SCIENCE, show);
  }, []);
  const { a, b, rows, eventOnly } = comparison;
  const open = OPEN.flatMap((id) => rows.find((r) => r.id === id) ?? []);
  const rest = rows.filter((r) => !OPEN.includes(r.id));
  const row = (r: ComparisonRow) => (
    <section key={r.id} data-row={r.id} data-ask-topic={ROW_TOPIC[r.id]} aria-labelledby={`row-${r.id}`} className="mt-9 border-t border-rule pt-6">
      <h2 id={`row-${r.id}`} data-return-key={r.id} tabIndex={-1} className="title-section outline-none">
        {TITLES[r.id] ?? r.title}
      </h2>
      {r.note && <p className="text-[0.9375rem] text-ink-soft">{r.note}</p>}
      {r.shared && (
        <div className="mt-3 max-w-3xl">
          <h3 className="mb-1 font-semibold">Both methods</h3>
          <RichText markdown={r.shared} />
        </div>
      )}
      <div className="mt-3 grid gap-x-12 gap-y-6 md:grid-cols-2">
        {([[a, r.a], [b, r.b]] as const).map(([m, cell]) => (
          <div key={m.id} data-ask-method={m.id}>
            <h3 className="mb-1 font-semibold">{titles[m.id]}</h3>
            <CellContent cell={cell} rowId={r.id} />
          </div>
        ))}
      </div>
    </section>
  );
  return (
    <>
      <section id="compare-help" data-ask-topic="sideEffects" aria-labelledby="compare-help-title" className="mt-10 rounded-card border-l-[5px] border-warning bg-warning-soft px-5 py-5 md:px-7">
        <h2 id="compare-help-title" className="title-section flex items-center gap-3 text-warning">
          <Icon name="alert" className="size-7" /> Risks and when to get help
        </h2>
        <WarningSigns text={emergency} />
        <div className="mt-1 flex flex-wrap gap-x-7">
          <a href="tel:911" className="link-action text-warning">
            Call 911
          </a>
          <CareLinks inline />
        </div>
      </section>
      {open.filter((r) => !(eventOnly && r.id === "typical-use")).map(row)}
      <div className="mt-9 border-t border-rule pt-4">
        <button type="button" aria-expanded={science} onClick={() => setScience(!science)} className="link-action no-underline! hover:underline!">
          {science ? "Hide the science" : "See the science"} <span aria-hidden="true" className="text-xl leading-none">{science ? "−" : "+"}</span>
        </button>
      </div>
      <div data-science hidden={!science}>
        {rest.map(row)}
      </div>
    </>
  );
}

export function CellContent({ cell, rowId }: { cell: Cell; rowId: string }): ReactNode {
  if (cell.kind === "missing") return <p className="text-ink-soft italic">Not in this draft</p>;
  if (cell.kind === "effects")
    return cell.effects.map((e) => (
      <div key={e.variant ?? e.method} className="mt-1">
        {e.label && <p className="font-medium">{e.label}</p>}
        <EffectNumbers effect={e} />
        <p>{e.label ? `With typical use, ${e.typical.people} get pregnant in the first year.` : peopleLine(e)}</p>
      </div>
    ));
  if (cell.kind === "measures") return <MeasureList measures={cell.measures} />;
  if (rowId === "know") return <WarningList markdown={cell.markdown} />;
  if (rowId === "check") return <Conditions markdown={cell.markdown} />;
  return <RichText markdown={cell.markdown} />;
}
