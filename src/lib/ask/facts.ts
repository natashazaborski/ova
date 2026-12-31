import { z } from "zod";
import { publishedFor, type Effects, type Figure } from "../content/effectiveness";
import { METHOD_IDS, type MethodId } from "../content/ids";
import { TOPIC_IDS } from "./types";

/**
 * Short statements Ask Ova may reason from and put in its own words. Each was
 * written from a public source that was read, not copied from the guides, so
 * it can go to an AI service while the guides are still private.
 */
const text = z.string().trim().min(1);
const factSchema = z.strictObject({
  id: text,
  /** A method, or "body" for how bodies work. */
  about: z.enum([...METHOD_IDS, "body"]),
  variant: text.nullable(),
  topics: z.array(z.enum(TOPIC_IDS)).min(1),
  says: text.max(330),
  /** It says "usually" or "may". Whoever repeats it has to as well. */
  hedge: z.boolean(),
  /** The animation step that shows it. */
  show: text.nullable(),
  sources: z.array(z.strictObject({ key: text, at: text })).min(1),
});
export const factsSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    version: text,
    date: z.iso.date(),
    status: z.enum(["draft", "in-review", "approved"]),
    publishable: z.boolean(),
    reviewedBy: text.nullable(),
    reviewedAt: z.iso.date().nullable(),
    notes: text,
    sources: z.record(z.string(), z.strictObject({ title: text, publisher: text, url: z.url(), date: text.nullable() })),
    facts: z.array(factSchema),
  })
  .superRefine(({ facts, sources }, ctx) => {
    if (new Set(facts.map((f) => f.id)).size !== facts.length) ctx.addIssue({ code: "custom", path: ["facts"], message: "has a repeated ID" });
    for (const f of facts) for (const s of f.sources) if (!sources[s.key]) ctx.addIssue({ code: "custom", path: ["facts", f.id], message: `names an unknown source, ${s.key}` });
  });
export type Facts = z.infer<typeof factsSchema>;
export type Fact = Facts["facts"][number];

/**
 * The figures in these come from the site's one set of records, turned into
 * percentages by code. A written answer may only use a number it is given, so
 * this is what lets one say "93%" and stops it saying "94%".
 */
export function withFigures(facts: Facts, effects: Effects): Facts {
  const sources = { ...facts.sources };
  const made = Object.values(effects).flat().flatMap((e): Fact[] => {
    const who = e.label ?? CALLED[e.method], base = e.variant ?? e.method, verb = e.method === "condoms" ? "are" : "is";
    const fact = (key: string, f: Figure, says: string): Fact => {
      const cited = publishedFor(f).map(({ at, ...page }, i) => ((sources[`${f.id}-${i}`] = page), { key: `${f.id}-${i}`, at }));
      return { id: `${base}.${key}`, about: e.method, variant: e.variant, topics: ["effectiveness"], says, hedge: true, show: null, sources: cited };
    };
    const about = (s: string) => (s.startsWith("over") ? s : `about ${s}`);
    return [
      fact("numbers", e.typical, e.correct ? `${who} ${verb} ${about(e.typical.effective)} effective in the first year with typical use. That means ${e.typical.people} get pregnant in that year. Typical use includes the odd mistake.` : `${who} ${verb} ${about(e.typical.effective)} effective in the first year. That means ${e.typical.people} get pregnant in that year.`),
      ...(e.correct ? [fact("perfect", e.correct, `${who} ${verb} ${about(e.correct.effective)} effective in the first year with correct use every time. That means ${e.correct.people} get pregnant in that year.`)] : []),
      ...(e.correct ? [fact("correct", e.correct, `Using ${e.label?.toLowerCase() ?? CALLED[e.method].toLowerCase()} correctly means: ${e.means}`)] : []),
    ];
  });
  if (!made.length) return facts;
  const replaced = new Set(made.map((f) => f.id));
  return { ...facts, sources, facts: [...facts.facts.filter((f) => !replaced.has(f.id)), ...made] };
}
const CALLED: Record<MethodId, string> = { "combined-pill": "The combined pill", patch: "The patch", ring: "The ring", "mini-pill": "The mini pill", shot: "The shot", implant: "The implant", "hormonal-iud": "The hormonal IUD", "copper-iud": "The copper IUD", condoms: "Condoms", emergency: "Emergency contraception", permanent: "Tubal surgery" };

/** Reasons these cannot be used for the public. The same bar as the guides. */
export const factsBlockers = (f: Facts): string[] => [
  ...(f.publishable ? [] : ["publishable is not true"]),
  ...(f.status === "approved" ? [] : [`status is "${f.status}"`]),
  ...(f.reviewedBy && f.reviewedAt ? [] : ["it has no reviewer or date"]),
];

/** Leaves out whole guides and single statements that were taken back. */
export const factsLeft = (facts: Facts, withdrawn: { methods: readonly string[]; passages: readonly string[] } | null): Facts =>
  withdrawn ? { ...facts, facts: facts.facts.filter((f) => !withdrawn.methods.includes(f.about) && !withdrawn.passages.includes(`fact.${f.id}`)) } : facts;
