"use client";

import { Fragment, type ReactNode } from "react";
import { passageId } from "@/lib/content/passages";
import { parseBlocks, toSentences } from "@/lib/content/text";
import { Term, useTerms } from "../terms/terms";
import { useActivePassage } from "./visual-context";

/**
 * Guide text as flowing prose. Each sentence has an ID the picture can light
 * up, and the first use of a science word opens its meaning.
 */
export function Narrative({ methodId, source, markdown, className = "" }: { methodId: string; source: string; markdown: string; className?: string }) {
  const active = useActivePassage(), terms = useTerms();
  const used = new Set<string>();
  let index = 0;

  const sentences = (text: string): ReactNode =>
    toSentences(text).map((sentence, i) => {
      const id = passageId(methodId, source, index++);
      return (
        <Fragment key={id}>
          {i > 0 && " "}
          <span data-passage={id} data-active={active === id || undefined} tabIndex={-1} className="passage">
            {(terms?.mark(sentence, used) ?? [{ text: sentence }]).map((part, j) => ("termId" in part && part.termId ? <Term key={j} id={part.termId} word={part.text} /> : <Fragment key={j}>{part.text}</Fragment>))}
          </span>
        </Fragment>
      );
    });

  return (
    <div className={`space-y-3 ${className}`}>
      {parseBlocks(markdown).map((block, i) =>
        block.type === "list" ? (
          <ul key={i} className="space-y-2.5">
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
