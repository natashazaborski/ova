import type { MethodId } from "./ids";
import type { Plain, PlainGuide } from "./plain";
import type { Library, Method } from "./schema";
import { getAnnualMeasures } from "./comparison";
import { stripBullet } from "./text";
import type { MethodCard } from "./selectors";

/** What a page says first about a method. Uses the guide's own words when there is no plain layer. */
export type GuideWords = Pick<PlainGuide, "title" | "summary" | "like" | "tricky" | "how" | "use" | "the" | "compareWith"> & { periods: string };

export function guideWords(method: Method, plain: Plain | null): GuideWords {
  const mine = plain?.guides[method.id];
  if (mine) return mine;
  const { title, summary, pros, cons } = method.displayDraft;
  const lines = (list: string[]) => list.map((l) => `${stripBullet(l).trim().replace(/\.$/, "")}.`);
  return { title, summary, like: lines(pros.slice(0, 2)).join(" "), tricky: lines(cons.slice(0, 2)).join(" "), how: method.inDepth.sections["How it works"].split("\n\n").at(-1)!.split("\n")[0], use: lines([...pros, ...cons]), the: title, compareWith: null, periods: method.simple.sections["Effect on your cycle"] };
}

export const plainCard = (card: MethodCard, plain: Plain | null): MethodCard => {
  const mine = plain?.guides[card.id];
  return mine ? { ...card, title: mine.title, summary: mine.summary } : card;
};
export const titlesOf = (library: Library, plain: Plain | null): Record<MethodId, string> =>
  Object.fromEntries(library.methods.map((m) => [m.id, plain?.guides[m.id].title ?? m.displayDraft.title])) as Record<MethodId, string>;

/** "About 7 in 100". The exact figure is always shown beside it. */
export function inEverydayWords(method: Method): string[] | null {
  const measures = getAnnualMeasures(method);
  if (!measures) return null;
  return measures.map(({ label, value }) => {
    const top = Number(/[\d.]+$/.exec(value)?.[0]);
    const share = /^under/i.test(value) || top < 1 ? "fewer than 1 in 100 people" : `about ${value} in 100 people`;
    return `${label ? `${label} condoms: ` : ""}${label ? share : share[0].toUpperCase() + share.slice(1)} get pregnant in a year.`;
  });
}

/** The emergency line, opened out so each warning sign can be found at a glance. No word is dropped. */
export function warningSigns(text: string): { lead: string; signs: string[]; rest: string } | null {
  const match = /^GET EMERGENCY CARE (\(call 911\)) for ([^.]+)\. ?(.*)$/.exec(text);
  if (!match) return null;
  const signs = match[2].split(/, (?:or )?/).map((s) => s.trim()).filter(Boolean);
  return signs.length > 2 ? { lead: `Get emergency care ${match[1]} for:`, signs, rest: match[3] } : null;
}
