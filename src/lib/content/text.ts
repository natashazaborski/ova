/**
 * A deliberately small Markdown reader for the subset the guides use:
 * paragraphs, "-" lists, "1." lists and **bold**. It returns plain data, so
 * raw HTML in a source file can only ever be displayed as text.
 */
export type Block =
  | { type: "paragraph"; text: string }
  | { type: "list"; ordered: boolean; items: string[] };

export function parseBlocks(markdown: string): Block[] {
  const blocks: Block[] = [];
  let open: Block | null = null;

  for (const line of markdown.split("\n")) {
    if (line.trim() === "") {
      open = null;
      continue;
    }
    const item = /^(-|\d+\.) (.*)$/.exec(line);
    if (item) {
      const ordered = item[1] !== "-";
      if (open?.type !== "list" || open.ordered !== ordered) {
        open = { type: "list", ordered, items: [] };
        blocks.push(open);
      }
      open.items.push(item[2]);
    } else if (open?.type === "paragraph") {
      open.text += `\n${line}`;
    } else {
      open = { type: "paragraph", text: line };
      blocks.push(open);
    }
  }
  return blocks;
}

export type Inline = { text: string; bold: boolean };

export function parseInline(text: string): Inline[] {
  return text
    .split(/(\*\*.+?\*\*)/)
    .filter(Boolean)
    .map((part) =>
      /^\*\*.+\*\*$/.test(part) ? { text: part.slice(2, -2), bold: true } : { text: part, bold: false },
    );
}

export const stripBullet = (line: string) => line.replace(/^- /, "");

/** Splits "RARE: blood clots." into its frequency label and the rest. */
export function splitFrequency(item: string): { label: string | null; text: string } {
  const match = /^((?:VERY |UN)?(?:COMMON|RARE)\b[^:.]{0,30}): ([\s\S]*)$/.exec(item);
  return match ? { label: match[1], text: match[2] } : { label: null, text: item };
}

/**
 * The "Who should check first" copy is one long sentence of conditions
 * separated by semicolons. This only finds the breaks. Every word is kept,
 * and lead + items + rest always rebuilds the original.
 */
export function splitConditions(paragraph: string): { lead: string; items: string[]; rest: string } | null {
  const match = /^(\*\*.+?:\*\*) ([\s\S]*)$/.exec(paragraph);
  if (!match) return null;
  const [, lead, body] = match;
  const lastBreak = body.lastIndexOf("; ");
  if (lastBreak === -1) return null;
  const end = body.indexOf(". ", lastBreak);
  const sentence = end === -1 ? body : body.slice(0, end + 1);
  const rest = end === -1 ? "" : body.slice(end + 2);
  return { lead, items: sentence.split(/(?<=;) /), rest };
}

/** Splits after a full stop. Joining with a space rebuilds the original. */
export const toSentences = (text: string): string[] => text.split(/(?<=\.) (?=[A-Z])/);

export type TermPart = { text: string; term?: string };

/** Marks the first mention of each glossary term. Changes no wording. */
export function markTerms(text: string, terms: string[], used: Set<string>): TermPart[] {
  const open = terms.filter((t) => !used.has(t)).sort((a, b) => b.length - a.length);
  let first: { index: number; length: number; term: string } | null = null;
  for (const term of open) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const match = new RegExp(`\\b${escaped}\\b`, term === term.toUpperCase() ? "" : "i").exec(text);
    if (match && (!first || match.index < first.index)) first = { index: match.index, length: match[0].length, term };
  }
  if (!first) return text ? [{ text }] : [];
  used.add(first.term);
  const end = first.index + first.length;
  const before = text.slice(0, first.index);
  return [...(before ? [{ text: before }] : []), { text: text.slice(first.index, end), term: first.term }, ...markTerms(text.slice(end), terms, used)];
}
