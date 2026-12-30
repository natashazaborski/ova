/**
 * Compares the plain-English layer with the professional guides it came from.
 * It finds things a person should look at. It cannot say that wording is
 * medically right, or that a child would understand it.
 *
 * The full report quotes drafts, so it goes in content/drafts/audit, which Git
 * ignores. What is printed here holds counts and IDs only.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const read = (name) => JSON.parse(readFileSync(`content/drafts/${name}`, "utf8"));
const PLAIN = "Ova-Plain-English.v1.json";
if (!existsSync(`content/drafts/${PLAIN}`)) throw new Error(`content/drafts/${PLAIN} is needed.`);
const plain = read(PLAIN), library = read("Ova-Content-Draft.json"), captions = read("Ova-Explainer-Captions.json"), companion = read("Ova-Plain-English-Draft.json");

/* ---------- Reading level. A rough guide, never proof of understanding. ---------- */
const syllables = (word) => {
  const w = word.toLowerCase().replace(/[^a-z]/g, "");
  if (w.length <= 3) return 1;
  return Math.max(1, (w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "").replace(/^y/, "").match(/[aeiouy]{1,2}/g) ?? []).length);
};
const sentences = (text) => text.replace(/\*\*/g, "").split(/(?<=[.!?:;])\s+|\n+/).map((s) => s.replace(/^- /, "").trim()).filter((s) => /[a-z]/i.test(s));
const wordsOf = (text) => text.match(/[A-Za-z][A-Za-z’'-]*/g) ?? [];
function grade(text) {
  const s = sentences(text), w = s.flatMap(wordsOf);
  if (!w.length) return { grade: 0, perSentence: 0, long: 0 };
  const syl = w.reduce((n, x) => n + syllables(x), 0);
  return { grade: +(0.39 * (w.length / s.length) + 11.8 * (syl / w.length) - 15.59).toFixed(1), perSentence: +(w.length / s.length).toFixed(1), long: Math.round((w.filter((x) => syllables(x) >= 3).length / w.length) * 100) };
}

/* ---------- Facts ---------- */
const NUMBER = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const numbers = (text) => [...new Set([...text.toLowerCase().matchAll(/\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\b/g)].map((m) => String(NUMBER[m[1]] ?? m[1])))].filter((n) => n !== "1");
const HEDGE = /\b(usually|often|can|may|might|could|some|sometimes|many|helps?|harder|mainly|lower|about|depends|likely|doesn’t always|chance|most|mostly)\b/i;
const EFFECT = /\b(releas|pregnan|fertiliz|periods?|bleed|cramps?|hurt|sperm)/i;
const ABSOLUTE = /\b(always|never|guarantee\w*|100%|impossible|completely|totally|prevents pregnancy|can’t get pregnant|perfect|best)\b/i;
const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);
const all = (method) => [method.displayDraft.summary, method.displayDraft.hormoneFieldRaw, method.displayDraft.annualTypicalUseRaw, ...Object.values(method.simple.sections), ...Object.values(method.inDepth.sections), library.sharedGuidance.intro].join("\n");

const SOURCE = { summary: (m) => m.displayDraft.summary, like: (m) => m.simple.sections.Pros, tricky: (m) => m.simple.sections.Cons, how: (m) => m.inDepth.sections["How it works"], shorter: (m) => m.inDepth.sections["How it works"], why: (m) => m.inDepth.sections["How it works"], delivery: (m) => m.inDepth.sections["What happens in your body"], periods: (m) => `${m.inDepth.sections["Effect on your cycle"]}\n${m.simple.sections["Good to know (warnings)"]}`, use: (m) => `${m.simple.sections.Pros}\n${m.simple.sections.Cons}\n${m.displayDraft.summary}` };
const steps = plain.captions.entries;
const changed = [], look = [], levels = [];
for (const method of library.methods) {
  const g = plain.guides[method.id], original = all(method), known = new Set(numbers(original));
  const before = [method.displayDraft.summary, ...method.displayDraft.pros, ...method.displayDraft.cons, method.inDepth.sections["How it works"]].join("\n");
  const after = [g.summary, g.like, g.tricky, g.how].join("\n");
  levels.push({ id: method.id, before: grade(before), after: grade(after) });
  const films = Object.keys(steps).filter((id) => id === method.id || id.startsWith(`${method.id}.`));
  const pairs = library.methods.filter((o) => o.id !== method.id && plain.compare.fragments[o.id] && plain.compare.fragments[method.id]).length;
  for (const [field, from] of Object.entries(SOURCE)) {
    const text = Array.isArray(g[field]) ? g[field].join(" ") : g[field], old = from(method);
    changed.push({ id: `${method.id}.${field}`, before: old, after: text, from: hash(old), to: hash(text), depends: { films, handout: true, askOva: true, comparisons: field === "how" || field === "why" ? 0 : pairs, audio: field === "how" || field === "delivery" ? films.map((f) => `${f}.mp3`) : [] } });
    const missing = numbers(text).filter((n) => !known.has(n));
    if (missing.length) look.push({ id: `${method.id}.${field}`, why: `number not in the full guide: ${missing.join(", ")}`, text });
    for (const s of sentences(text)) {
      if (ABSOLUTE.test(s)) look.push({ id: `${method.id}.${field}`, why: "sounds absolute", text: s });
      else if (EFFECT.test(s) && !HEDGE.test(s)) look.push({ id: `${method.id}.${field}`, why: "effect stated without a qualifier", text: s });
    }
  }
}
for (const [id, entry] of Object.entries(steps)) {
  const old = captions.entries[id], method = library.methods.find((m) => id === m.id || id.startsWith(`${m.id}.`));
  const words = Object.values(entry.steps).map((s) => s.caption).join(" ");
  if (old) levels.push({ id: `film ${id}`, before: grade(Object.values(old.steps).map((s) => s.caption).join(" ")), after: grade(words) });
  for (const [step, { caption }] of Object.entries(entry.steps)) {
    changed.push({ id: `film.${id}.${step}`, before: old?.steps[step]?.caption ?? null, after: caption, from: old?.steps[step] ? hash(old.steps[step].caption) : null, to: hash(caption), depends: { films: [id], handout: false, askOva: true, comparisons: 0, audio: [`${id}.mp3`] } });
    const known = new Set(numbers(method ? all(method) : JSON.stringify(library.cycle)));
    const missing = numbers(caption).filter((n) => !known.has(n));
    if (missing.length) look.push({ id: `film.${id}.${step}`, why: `number not in the full guide: ${missing.join(", ")}`, text: caption });
    for (const s of sentences(caption)) if (EFFECT.test(s) && !HEDGE.test(s)) look.push({ id: `film.${id}.${step}`, why: "effect stated without a qualifier", text: s });
  }
}
/* ---------- Every source quote still has to be there ---------- */
const broken = [];
for (const [id, topics] of Object.entries(plain.compare.fragments)) {
  const m = library.methods.find((x) => x.id === id);
  for (const [topic, f] of Object.entries(topics)) for (const { section, quote } of f.sources) {
    const body = section === "Summary" ? m.displayDraft.summary : section === "Hormones" ? m.displayDraft.hormoneFieldRaw : (m.simple.sections[section] ?? m.inDepth.sections[section] ?? "");
    if (!body.includes(quote)) broken.push(`${id}.${topic}: "${quote}" is not in ${section}`);
  }
}
const added = Object.entries(plain.glossary).filter(([, t]) => t.from === "added").map(([id]) => id);
const altered = Object.entries(companion.guides).flatMap(([id, g]) => [["title", "title"], ["summary", "summary"], ["whatYouMightLike", "like"], ["whatCanBeTricky", "tricky"], ["howItWorks", "how"]].filter(([a, b]) => g[a] !== plain.guides[id][b]).map(([a]) => `${id}.${a}`));

const mean = (list, side) => +(list.reduce((n, l) => n + l[side].grade, 0) / list.length).toFixed(1);
const guides = levels.filter((l) => !l.id.startsWith("film")), films = levels.filter((l) => l.id.startsWith("film"));
const summary = { version: plain.version, date: plain.date, status: plain.status, publishable: plain.publishable, readingGrade: { guides: { before: mean(guides, "before"), after: mean(guides, "after"), hardest: guides.toSorted((a, b) => b.after.grade - a.after.grade)[0] }, films: { before: mean(films, "before"), after: mean(films, "after"), hardest: films.toSorted((a, b) => b.after.grade - a.after.grade)[0] } }, passagesToReview: changed.length, linesToLookAt: look.length, wordsWithNoGuideSource: added.length, companionLinesChanged: altered.length, brokenQuotes: broken.length };

mkdirSync("content/drafts/audit", { recursive: true });
writeFileSync("content/drafts/audit/plain-v1.json", JSON.stringify({ summary, levels, look, added, altered, broken, changed }, null, 2) + "\n");
const row = (cells) => `| ${cells.map((c) => String(c ?? "").replace(/\n/g, " / ").replace(/\|/g, "/")).join(" | ")} |`;
writeFileSync("content/drafts/audit/plain-v1.md", [
  `# Plain-English audit, version ${plain.version}`, "", "Private: quotes draft wording. Nothing here is approved.", "",
  "## Reading level (Flesch-Kincaid grade, a rough guide only)", "", row(["Text", "Before", "After", "Words per sentence, after"]), row(["---", "---", "---", "---"]), ...levels.map((l) => row([l.id, l.before.grade, l.after.grade, l.after.perSentence])), "",
  "## Lines a reviewer should look at", "", row(["Where", "Why", "Text"]), row(["---", "---", "---"]), ...look.map((l) => row([l.id, l.why, l.text])), "",
  "## Words explained that the guides do not define", "", ...added.map((id) => `- **${id}:** ${plain.glossary[id].whatItIs} ${plain.glossary[id].whatItDoes ?? ""}`), "",
  "## Every changed passage, and what depends on it", "", row(["ID", "Before", "After", "Used in"]), row(["---", "---", "---", "---"]), ...changed.map((c) => row([c.id, c.before ?? "(new)", c.after, [...c.depends.films.map((f) => `film ${f}`), ...(c.depends.handout ? ["handout"] : []), ...(c.depends.comparisons ? [`${c.depends.comparisons} comparisons`] : []), "Ask Ova", ...c.depends.audio.map((a) => `recording ${a}`)].join(", ")])), "",
].join("\n"));
console.log(JSON.stringify(summary, null, 2));
if (broken.length) {
  console.error(`Broken source quotes:\n${broken.join("\n")}`);
  process.exit(1);
}
