import type { MethodId } from "./ids";
import type { Library } from "./schema";
import { stripBullet } from "./text";

export type SearchEntry =
  | { kind: "method"; id: MethodId; title: string; summary: string; extra: string }
  | { kind: "term"; title: string; summary: string; extra: string }
  | { kind: "page"; href: string; title: string; summary: string; extra: string };

export function buildSearchIndex(library: Library): SearchEntry[] {
  return [
    ...library.methods.map((m): SearchEntry => ({
      kind: "method",
      id: m.id,
      title: m.displayDraft.title,
      summary: m.displayDraft.summary,
      extra: [m.displayDraft.hormoneFieldRaw, ...[...m.displayDraft.pros, ...m.displayDraft.cons].map(stripBullet)].join(" "),
    })),
    {
      kind: "page",
      href: "/anatomy#cycle",
      title: library.cycle.simple.heading,
      summary: library.cycle.simple.intro.split("\n\n")[0],
      extra: "period menstrual cycle ovulation",
    },
    ...library.glossary.map((g): SearchEntry => ({
      kind: "term",
      title: g.term,
      summary: g.simple,
      extra: g.scientific,
    })),
  ];
}

const FILLER = new Set(
  "a an and are can do does for how i in is it me my of on or the to what when where which who why will with work works".split(" "),
);

const words = (text: string): string[] => text.toLowerCase().match(/[a-z0-9]+/g) ?? [];

/** Matches titles first, then summaries, then supporting text. Runs locally. */
export function searchEntries(entries: SearchEntry[], query: string): SearchEntry[] {
  const all = words(query);
  const meaningful = all.filter((w) => !FILLER.has(w));
  const wanted = meaningful.length > 0 ? meaningful : all;
  if (wanted.length === 0) return [];

  const score = (entry: SearchEntry) => {
    const title = words(entry.title);
    const summary = words(entry.summary);
    const extra = words(entry.extra);
    let total = 0;
    let hits = 0;
    for (const w of wanted) {
      // "pills" should find "pill"; short words must match from the start.
      const stem = w.length > 3 ? w.replace(/s$/, "") : w;
      const has = (list: string[]) => list.some((x) => x.startsWith(stem));
      const points = title.includes(w) ? 12 : has(title) ? 9 : has(summary) ? 3 : has(extra) ? 1 : 0;
      if (points > 0) hits += 1;
      total += points;
    }
    return { total, complete: hits === wanted.length };
  };

  const scored = entries.map((entry) => ({ entry, ...score(entry) })).filter((r) => r.total > 0);
  const complete = scored.filter((r) => r.complete);
  return (complete.length > 0 ? complete : scored).sort((x, y) => y.total - x.total).map((r) => r.entry);
}
