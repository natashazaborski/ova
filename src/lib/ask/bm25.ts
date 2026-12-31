import { keywords, stem } from "./topics";

/**
 * A small index of what Ask Ova may use, built in memory from files on this
 * server. Rare words count for more, repeats count for less, and long entries
 * get no advantage. Nothing is looked up anywhere else.
 */
export type Doc = { id: string; /** Method, kind and topic, so "patch" finds a line that only says "it". */ head: string; text: string };
export type Index = { version: string; search: (question: string) => Map<string, number> };

const K1 = 1.4, B = 0.6;
/** Everyday words for the same thing, so a plain question finds a careful line. */
const ALSO: Record<string, string[]> = Object.fromEntries(
  [["ovary", "ovulation", "ovulate", "egg"], ["mucus", "fluid", "cervix", "cervical"], ["heavy", "heavier", "bleeding", "bleed", "period"], ["hurt", "painful", "cramp", "pain"], ["last", "years", "long"], ["late", "missed", "forgot", "miss"], ["fat", "weight", "weigh"], ["sick", "nausea"], ["remove", "removed", "take out", "taken"], ["baby", "fertility", "pregnant"], ["signal", "lh"], ["string", "strings", "thread"], ["feel", "felt"], ["skin", "sticker"]].flatMap((group) => group.map((w) => [stem(w), group.filter((o) => o !== w).flatMap((o) => keywords(o))])),
);
const tokens = (text: string) => text.toLowerCase().match(/[a-z][a-z'-]*|\d+/g)?.map((w) => stem(w)) ?? [];

export function buildIndex(docs: Doc[]): Index {
  const rows = docs.map((d) => { const words = [...tokens(d.text), ...tokens(d.head)], count = new Map<string, number>(); for (const w of words) count.set(w, (count.get(w) ?? 0) + 1); return { id: d.id, count, size: words.length }; });
  const average = rows.reduce((n, r) => n + r.size, 0) / Math.max(1, rows.length), holds = new Map<string, number>();
  for (const r of rows) for (const w of r.count.keys()) holds.set(w, (holds.get(w) ?? 0) + 1);
  const weight = (w: string) => Math.log(1 + (rows.length - (holds.get(w) ?? 0) + 0.5) / ((holds.get(w) ?? 0) + 0.5));
  // Changes when any entry does, so nothing worked out from an old one is kept.
  let sum = 5381;
  for (const d of docs) for (const c of `${d.id}|${d.head}|${d.text}\n`) sum = ((sum * 33) ^ c.charCodeAt(0)) >>> 0;
  return {
    version: `${docs.length}-${sum.toString(36)}`,
    search: (question) => {
      const asked = new Map<string, number>();
      for (const w of [...keywords(question), ...(question.toLowerCase().match(/\b(lh|fsh|sti|iud)s?\b/g) ?? []).map(stem)]) {
        asked.set(w, 1);
        for (const o of ALSO[w] ?? []) if (!asked.has(o)) asked.set(o, 0.45);
      }
      const out = new Map<string, number>();
      for (const r of rows) {
        let score = 0;
        for (const [w, share] of asked) { const n = r.count.get(w); if (n) score += share * weight(w) * ((n * (K1 + 1)) / (n + K1 * (1 - B + (B * r.size) / average))); }
        if (score > 0) out.set(r.id, score);
      }
      return out;
    },
  };
}
