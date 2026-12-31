/** `npm run content:numbers`. Lists every effectiveness figure for the reviewer: what is shown, where it is from, and who disagrees. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { openApp } from "./load.mjs";

const FILE = "content/drafts/Ova-Effectiveness.v1.json", OUT = "content/drafts/review/Effectiveness-Decisions.md";
if (!existsSync(FILE)) throw new Error(`${FILE} is missing.`);
const app = await openApp();
const { numbersSchema, disagreements, effectsOf, numbersBlockers } = await app.load("src/lib/content/effectiveness.ts");
const { titlesOf } = await app.load("src/lib/content/words.ts");
const n = numbersSchema.parse(JSON.parse(readFileSync(FILE, "utf8"))), library = JSON.parse(readFileSync("content/drafts/Ova-Content-Draft.json", "utf8"));
const titles = titlesOf(library, JSON.parse(readFileSync("content/drafts/Ova-Plain-English.v1.json", "utf8"))), effects = effectsOf(n);
await app.close();
const cite = (r) => { const s = n.sources[r.source]; return `${s.url ? `[${s.publisher}](${s.url})` : s.publisher}${s.date ? `, ${s.date.slice(0, 4)}` : ", no year given"} (${s.jurisdiction})`; };
const kind = (r) => ({ "condoms.external": "External condoms", "condoms.internal": "Internal condoms" })[r.variant] ?? titles[r.method];
const rows = disagreements(n), split = rows.filter((x) => x.others.some((o) => !o.agrees));
const figure = (r) => { const e = effects[r.method].find((x) => x.variant === r.variant); return (r.basis === "correct" ? e.correct : e.typical).effective; };
const missing = library.methods.filter((m) => !effects[m.id]).map((m) => titles[m.id]);
const text = [
  "# Effectiveness figures to decide", "",
  "**Private: draft figures. Not approved, not for publication.**", "",
  `Written for: the clinician or pharmacist who reviews Ova, and Keea. ${rows.length} figures are shown on the site. ${split.length} of them have a published source that disagrees. Nobody has approved any of them, and none was averaged.`, "",
  "Typical-use figures are the ones already in Keea’s draft. Correct-use figures are from the World Health Organization table. “Effective” is 100% minus the pregnancies in the first year.", "",
  "## Decide these first", "",
  ...split.flatMap(({ shown, others }) => [
    `### ${kind(shown)}, ${shown.basis} use`, "",
    `- **Shown now:** ${shown.words} per 100, which the site gives as ${figure(shown)} effective. From ${cite(shown)}.`,
    ...others.filter((o) => !o.agrees).map((o) => `- **Disagrees:** “${o.record.words}”. ${cite(o.record)}, ${o.record.at}.${o.record.note ? ` ${o.record.note}` : ""}`),
    ...others.filter((o) => o.agrees).map((o) => `- Agrees: “${o.record.words}”. ${cite(o.record)}.`),
    "", "Decision: ☐ keep ☐ change to ________  Reviewer and date: ______________________", "",
  ]),
  "## Every other figure shown", "",
  "| Method | Use | Source prints | Site shows | From | Same figure in |", "| --- | --- | --- | --- | --- | --- |",
  ...rows.filter((x) => !split.includes(x)).map(({ shown, others }) => `| ${kind(shown)} | ${shown.basis} | ${shown.words} per 100 | ${figure(shown)} | ${cite(shown)} | ${others.filter((o) => o.agrees).map((o) => cite(o.record)).join("; ") || "nothing else read"} |`),
  "", "## Figures left out on purpose", "",
  ...n.records.filter((r) => r.use === "other" && r.basis === "correct").map((r) => `- **${kind(r)}, correct use:** “${r.words}”, ${cite(r)}. ${r.note}`),
  "", "## What “using it correctly” says", "",
  ...Object.entries(n.correctUse).flatMap(([m, c]) => [`- **${titles[m]}:** ${c.text} *(${c.sources.map((s) => `${n.sources[s.key].publisher}, ${s.at}`).join("; ")})*`]),
  "", "## Missing", "",
  `- No yearly figure, on purpose: ${missing.join(", ") || "none"}. It is used once, after sex.`,
  "- No source that was read gives separate figures for the two mini pills. The site shows one figure for both.",
  "- The Canadian default has not been chosen. The patch and the pill are 93% here and 91% on MyHealth Alberta.",
  "- The World Health Organization table has no date on it.", "",
  `To approve, fill in each record’s \`review\` in \`${FILE}\`. ${numbersBlockers(n).length} things still block release.`, "",
].join("\n");
mkdirSync("content/drafts/review", { recursive: true });
writeFileSync(OUT, text);
console.log(`${rows.length} figures shown, ${split.length} with a source that disagrees: ${split.map((x) => x.shown.id).join(", ")}.\n${OUT}`);
