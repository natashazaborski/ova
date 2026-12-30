/** Finds glossary words in running text. Changes no wording. */
export type TermName = { id: string; names: string[] };
export type TextPart = { text: string; termId?: string };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const isShort = (name: string) => /^[A-Z][A-Za-z]*[A-Z]s?$/.test(name);

/**
 * One pattern for every name, longest first, so "uterine lining" wins over
 * "lining" and a word inside another word is never matched. LH, FSH and other
 * short forms match only in capitals.
 */
export function buildMatcher(terms: TermName[]) {
  const owner = new Map<string, string>(), names: string[] = [];
  for (const { id, names: own } of terms)
    for (const name of own) {
      const key = isShort(name) ? name : name.toLowerCase();
      if (owner.has(key)) continue;
      owner.set(key, id);
      names.push(name);
    }
  names.sort((a, b) => b.length - a.length);
  const source = names.map((n) => (isShort(n) ? escape(n) : [...escape(n)].map((c) => (/[a-z]/i.test(c) ? `[${c.toLowerCase()}${c.toUpperCase()}]` : c)).join(""))).join("|");
  const pattern = names.length ? new RegExp(`(?<![\\p{L}\\p{N}-])(?:${source})(?![\\p{L}\\p{N}])`, "gu") : null;
  /** Marks the first mention of each term. `used` carries over between blocks. */
  return (text: string, used: Set<string> = new Set()): TextPart[] => {
    if (!pattern) return text ? [{ text }] : [];
    const parts: TextPart[] = [];
    let at = 0;
    for (const match of text.matchAll(pattern)) {
      const id = owner.get(match[0]) ?? owner.get(match[0].toLowerCase());
      if (!id || used.has(id)) continue;
      used.add(id);
      if (match.index > at) parts.push({ text: text.slice(at, match.index) });
      parts.push({ text: match[0], termId: id });
      at = match.index + match[0].length;
    }
    if (at < text.length) parts.push({ text: text.slice(at) });
    return parts;
  };
}
