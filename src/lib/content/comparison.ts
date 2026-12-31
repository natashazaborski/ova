import type { Effect, Effects } from "./effectiveness";
import type { MethodId } from "./ids";
import type { Library, Method } from "./schema";
import { getMethod, getStiNotes, toCard, type MethodCard } from "./selectors";
import { parseBlocks, stripBullet } from "./text";

/** A figure exactly as the source states it. Never converted to one number. */
export type Measure = { label: string | null; value: string };

export function getAnnualMeasures(method: Method): Measure[] | null {
  const raw = method.displayDraft.annualTypicalUseRaw;
  if (method.comparisonMode === "event-only") return null;
  if (method.comparisonMode === "separate-variants") {
    return raw.split(", ").map((part) => {
      const match = /^(\D+?) (\d.*)$/.exec(part);
      if (!match) return { label: null, value: part };
      return { label: match[1][0].toUpperCase() + match[1].slice(1), value: match[2] };
    });
  }
  return [{ label: null, value: raw }];
}

/** Statements about spans of several years, which never mix with annual ones. */
export function getLongTermNotes(method: Method): string[] {
  if (method.comparisonMode !== "separate-time-horizons") return [];
  return method.inDepth.sections["The numbers"]
    .split("\n")
    .filter((line) => /\bover \d+ years\b/.test(line))
    .map(stripBullet);
}

export type Cell =
  | { kind: "text"; markdown: string }
  | { kind: "measures"; measures: Measure[] }
  | { kind: "effects"; effects: Effect[] }
  | { kind: "missing" };

export type ComparisonRow = {
  id: string;
  title: string;
  /** Unit or context shown once, beside the row title. */
  note?: string;
  /** Section of the guide that this row came from. */
  guideSection: GuideSection;
  /** Paragraphs that are word-for-word the same in both guides. */
  shared?: string;
  a: Cell;
  b: Cell;
};

export type GuideSection = "overview" | "cycle" | "how" | "know" | "check" | "numbers";

export type Comparison = {
  a: MethodCard;
  b: MethodCard;
  /** Set when a yearly figure would be misleading for this pair. */
  eventOnly: MethodCard | null;
  rows: ComparisonRow[];
};

const textCell = (markdown: string): Cell =>
  markdown.trim() ? { kind: "text", markdown } : { kind: "missing" };

const listCell = (items: string[]): Cell => textCell(items.map((i) => `- ${i}`).join("\n"));

/** With `effects`, how well they work is said in the same figures as everywhere else. */
export function buildComparison(library: Library, idA: MethodId, idB: MethodId, effects: Effects = {}): Comparison | null {
  const a = getMethod(library, idA);
  const b = getMethod(library, idB);
  if (!a || !b || a.id === b.id) return null;

  const row = (
    id: string,
    title: string,
    guideSection: GuideSection,
    cell: (m: Method) => Cell,
    note?: string,
  ): ComparisonRow => ({ id, title, guideSection, note, a: cell(a), b: cell(b) });

  const eventOnly = [a, b].find((m) => m.comparisonMode === "event-only") ?? null;
  const rows: ComparisonRow[] = [
    row("benefits", "Potential benefits", "overview", (m) => textCell(m.simple.sections.Pros)),
    row("trade-offs", "Trade-offs", "overview", (m) => textCell(m.simple.sections.Cons)),
    row("what", "What it is", "overview", (m) => textCell(m.displayDraft.summary)),
    row("hormones", "Hormones", "overview", (m) => textCell(m.displayDraft.hormoneFieldRaw)),
  ];

  if (!eventOnly && effects[a.id] && effects[b.id]) rows.push(row("typical-use", "How well does it work in the first year?", "numbers", (m) => ({ kind: "effects", effects: effects[m.id]! })));
  else if (!eventOnly) {
    rows.push(
      row(
        "typical-use",
        "Pregnancies with typical use",
        "numbers",
        (m) => {
          const measures = getAnnualMeasures(m);
          return measures ? { kind: "measures", measures } : { kind: "missing" };
        },
        "Per 100 users, per year",
      ),
    );
  }
  if (getLongTermNotes(a).length > 0 || getLongTermNotes(b).length > 0) {
    rows.push(
      row(
        "long-term",
        "Over many years",
        "numbers",
        (m) => listCell(getLongTermNotes(m)),
        "A different time span from the yearly figure, so the two cannot be compared",
      ),
    );
  }

  rows.push(
    row("cycle", "Effect on your cycle", "cycle", (m) => textCell(m.inDepth.sections["Effect on your cycle"])),
    row("sti", "STI protection", "overview", (m) => listCell(getStiNotes(m))),
    shareParagraphs(row("how", "How it works", "how", (m) => textCell(m.inDepth.sections["How it works"]))),
    row("know", "Good to know", "know", (m) => textCell(m.simple.sections["Good to know (warnings)"])),
    row("check", "Who should check first", "check", (m) => textCell(m.simple.sections["Who should check first"])),
  );

  return { a: toCard(a), b: toCard(b), eventOnly: eventOnly && toCard(eventOnly), rows };
}

/** Lifts identical paragraphs out so nobody reads the same text twice. */
function shareParagraphs(row: ComparisonRow): ComparisonRow {
  if (row.a.kind !== "text" || row.b.kind !== "text") return row;
  const [pa, pb] = [row.a.markdown.split("\n\n"), row.b.markdown.split("\n\n")];
  const shared = pa.filter((p) => pb.includes(p) && parseBlocks(p)[0]?.type === "paragraph");
  // If one side would be left with nothing, repeating the text is clearer.
  if (shared.length === 0 || shared.length === pa.length || shared.length === pb.length) return row;
  const rest = (paragraphs: string[]) => textCell(paragraphs.filter((p) => !shared.includes(p)).join("\n\n"));
  return { ...row, shared: shared.join("\n\n"), a: rest(pa), b: rest(pb) };
}
