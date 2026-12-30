"use client";

import { OPEN_SCIENCE } from "../visual/open-science";

/**
 * Finds the library's own words where they already appear on the page and
 * marks them with the browser's highlight layer. The page's elements are
 * never changed, so selection, copying and React are unaffected.
 */
const NAME = "ova-ask";
const SKIP = "[data-ask-panel], .term-card, [data-transcript], .scene-label, noscript, script, style, .sr-only";
const LETTER = /[\p{L}\p{N}]/u;

type Letters = { text: string; at: [Text, number][] };

/** All letters under an element without spaces, so line breaks cannot matter. */
function read(root: Element): Letters {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let text = "";
  const at: Letters["at"] = [];
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    if (node.parentElement?.closest(SKIP)) continue;
    for (let i = 0; i < node.data.length; i++) {
      if (/\s/.test(node.data[i])) continue;
      text += node.data[i];
      at.push([node, i]);
    }
  }
  return { text: text.toLowerCase(), at };
}

const shown = (node: Text) => node.parentElement?.checkVisibility() ?? false;
/** Folded away: a closed disclosure, or the science nobody has opened yet. */
const folded = (node: Text): (() => void) | null => {
  const details = node.parentElement?.closest("details:not([open])");
  if (details) return details.checkVisibility() && !details.closest(".explainer") ? () => void ((details as HTMLDetailsElement).open = true) : null;
  return node.parentElement?.closest("[data-science][hidden]") ? () => void document.dispatchEvent(new Event(OPEN_SCIENCE)) : null;
};

export function findRange(roots: Element[], phrases: string[], unfold = false): Range | null {
  const wanted = phrases.map((p) => p.replace(/\s+/g, "").toLowerCase()).filter((p) => p.length > 1);
  for (const pass of unfold ? ["shown", "folded"] : ["shown"])
    for (const root of roots) {
      const { text, at } = read(root);
      for (const phrase of wanted) {
        for (let i = text.indexOf(phrase); i !== -1; i = text.indexOf(phrase, i + 1)) {
          const [first, start] = at[i], [last, end] = at[i + phrase.length - 1];
          // Whole words only, so "LH" is never found inside another word.
          if ((start > 0 && LETTER.test(first.data[start - 1])) || (LETTER.test(phrase.at(-1)!) && end + 1 < last.data.length && LETTER.test(last.data[end + 1]))) continue;
          if (pass === "shown" ? !shown(first) : !folded(first)) continue;
          if (pass === "folded") folded(first)!();
          const range = new Range();
          range.setStart(first, start);
          range.setEnd(last, end + 1);
          return range;
        }
      }
    }
  return null;
}

export function highlight(ranges: Range[]) {
  if (typeof Highlight === "undefined" || !CSS.highlights) return;
  if (ranges.length) CSS.highlights.set(NAME, new Highlight(...ranges));
  else CSS.highlights.delete(NAME);
}
