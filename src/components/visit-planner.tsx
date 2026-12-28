"use client";

import { useSearchParams } from "next/navigation";
import { useId, useState } from "react";
import { addQuestion, clearQuestions, editQuestion, removeQuestion, useVisitQuestions } from "@/lib/client/visit-list";
import { Icon } from "./icons";

type Option = { id: string; title: string };

/** Prompts only repeat the guide's own headings. They make no claims. */
const STARTERS = ["How does it work?", "What might change with my cycle?", "Who should check with a clinician first?", "What does it cost, and is it covered?"];

export function VisitPlannerFromUrl({ methods }: { methods: Option[] }) {
  const requested = useSearchParams().get("method") ?? "";
  const initial = methods.some((m) => m.id === requested) ? requested : "";
  return <VisitPlanner key={initial} methods={methods} initial={initial} />;
}

export function VisitPlanner({ methods, initial = "" }: { methods: Option[]; initial?: string }) {
  const questions = useVisitQuestions();
  const [methodId, setMethodId] = useState(initial);
  const [draft, setDraft] = useState("");
  const id = useId();
  const method = methods.find((m) => m.id === methodId);
  const starters = STARTERS.map((s) => (method ? `${method.title}: ${s}` : s));

  return (
    <div className="grid gap-x-16 gap-y-12 md:grid-cols-2">
      <div data-print="hide" className="min-w-0">
        {methods.length > 0 && (
          <div className="mb-8">
            <label htmlFor={`${id}-method`} className="font-semibold text-primary">
              Is there a method you want to discuss?
            </label>
            <div className="relative mt-2">
              <select
                id={`${id}-method`}
                value={methodId}
                onChange={(e) => setMethodId(e.target.value)}
                className="min-h-12 w-full appearance-none rounded-control border-[1.5px] border-control bg-surface pr-11 pl-4"
              >
                <option value="">I’m not sure yet</option>
                {methods.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
              <Icon name="chevron" className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2" />
            </div>
          </div>
        )}

        <h2 className="font-heading text-lg font-semibold">Suggested questions</h2>
        <ul className="mt-2 border-t border-rule">
          {starters.map((s) => {
            const added = questions.some((q) => q.text === s);
            return (
              <li key={s} className="border-b border-rule">
                <button
                  type="button"
                  disabled={added}
                  onClick={() => addQuestion(s)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 py-2 text-left enabled:hover:text-action disabled:text-ink-soft"
                >
                  {s}
                  <span className="inline-flex shrink-0 items-center gap-1 text-[0.9375rem] font-semibold whitespace-nowrap text-action">
                    <Icon name={added ? "check" : "plus"} className="size-4" />
                    {added ? "Added" : "Add"}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        <form
          className="mt-8"
          onSubmit={(e) => {
            e.preventDefault();
            addQuestion(draft);
            setDraft("");
          }}
        >
          <label htmlFor={`${id}-own`} className="font-semibold text-primary">
            Write your own
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              id={`${id}-own`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={300}
              autoComplete="off"
              className="min-h-12 min-w-0 flex-[1_1_12rem] rounded-control border-[1.5px] border-control bg-surface px-4"
            />
            <button type="submit" className="btn btn-quiet">
              Add
            </button>
          </div>
        </form>
      </div>

      <section aria-labelledby={`${id}-list`} className="min-w-0 self-start rounded-card bg-surface p-5 md:p-8 print:p-0">
        <h2 id={`${id}-list`} className="title-section">
          Your questions
        </h2>
        {questions.length === 0 ? (
          <p className="mt-3 text-ink-soft">Questions you add will show up here.</p>
        ) : (
          <>
            <ol className="mt-4 space-y-2">
              {questions.map((q, i) => (
                <li key={q.id} className="flex items-start gap-2">
                  <span aria-hidden="true" className="w-6 pt-2.5 font-semibold text-action">
                    {i + 1}
                  </span>
                  <textarea
                    aria-label={`Question ${i + 1}`}
                    value={q.text}
                    rows={1}
                    onChange={(e) => editQuestion(q.id, e.target.value)}
                    className="field-sizing-content min-h-11 min-w-0 flex-1 resize-none rounded-control border border-transparent px-2 py-2 hover:border-control focus:border-control print:hidden"
                  />
                  <span className="hidden print:block">{q.text}</span>
                  <button
                    type="button"
                    data-print="hide"
                    aria-label={`Remove question ${i + 1}`}
                    onClick={() => removeQuestion(q.id)}
                    className="grid size-11 shrink-0 place-items-center rounded-full text-ink-soft hover:bg-selected"
                  >
                    <Icon name="close" />
                  </button>
                </li>
              ))}
            </ol>
            <div data-print="hide" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-2">
              <button type="button" onClick={() => window.print()} className="btn btn-primary">
                <Icon name="print" /> Print my list
              </button>
              <button type="button" onClick={clearQuestions} className="link-action">
                Clear list
              </button>
            </div>
          </>
        )}
        <p data-print="hide" className="mt-6 border-t border-rule pt-4 text-[0.9375rem] text-ink-soft">
          Your list is not saved or sent. It disappears when you close or refresh this page.
        </p>
      </section>
    </div>
  );
}
