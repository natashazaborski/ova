"use client";

import { Fragment, useState, type ReactNode } from "react";
import { passageId } from "@/lib/content/passages";
import type { GlossaryTerm } from "@/lib/content/schema";
import { markTerms, parseBlocks, toSentences } from "@/lib/content/text";
import { useActivePassage } from "./visual-context";

/**
 * Guide text as flowing prose. Each sentence has an ID the stage can light
 * up, and the first use of a glossary term opens its definition in place.
 */
export function Narrative({ methodId, source, markdown, terms, className = "" }: { methodId: string; source: string; markdown: string; terms: GlossaryTerm[]; className?: string }) {
  const active = useActivePassage();
  const names = terms.map((t) => t.term);
  const used = new Set<string>();
  let index = 0;

  const sentences = (text: string): ReactNode =>
    toSentences(text).map((sentence, i) => {
      const id = passageId(methodId, source, index++);
      return (
        <Fragment key={id}>
          {i > 0 && " "}
          <span data-passage={id} data-active={active === id || undefined} tabIndex={-1} className="passage">
            {markTerms(sentence, names, used).map((part, j) => {
              const term = part.term && terms.find((t) => t.term === part.term);
              return term ? <InlineTerm key={j} text={part.text} term={term} /> : <Fragment key={j}>{part.text}</Fragment>;
            })}
          </span>
        </Fragment>
      );
    });

  return (
    <div className={`space-y-4 ${className}`}>
      {parseBlocks(markdown).map((block, i) =>
        block.type === "list" ? (
          <ul key={i} className="space-y-3">
            {block.items.map((item) => (
              <li key={item}>{sentences(item)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{sentences(block.text)}</p>
        ),
      )}
    </div>
  );
}

/** A span, not a button element, so the word stays selectable as text. */
function InlineTerm({ text, term }: { text: string; term: GlossaryTerm }) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen((o) => !o);
  return (
    <>
      <span
        role="button"
        tabIndex={0}
        aria-expanded={open}
        onClick={() => window.getSelection()?.isCollapsed !== false && toggle()}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            toggle();
          } else if (e.key === "Escape") setOpen(false);
        }}
        className="term"
      >
        {text}
      </span>
      {open && (
        <span role="note" className="definition">
          <span className="block">{term.simple}</span>
          <span className="mt-1 block text-[0.9375rem] text-ink-soft">
            <span className="font-semibold">Scientific:</span> {term.scientific}
          </span>
        </span>
      )}
    </>
  );
}
