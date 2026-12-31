import { z } from "zod";
import { METHOD_IDS, type MethodId } from "./ids";

/**
 * The one place for how well a method works. Every page, handout and answer
 * reads its figures from here, so they cannot disagree. Values are numbers
 * with a stated population, time and kind of use. No code reads a figure out
 * of a sentence, and no model does arithmetic.
 */
const text = z.string().trim().min(1);
const review = z.strictObject({ state: z.enum(["draft", "approved"]), reviewer: text.nullable(), date: z.iso.date().nullable(), decision: text.nullable() });
const value = z.discriminatedUnion("shape", [
  z.strictObject({ shape: z.literal("about"), low: z.number().min(0), high: z.number() }),
  z.strictObject({ shape: z.literal("range"), low: z.number().min(0), high: z.number() }),
  /** "Under 1": the top is known and the bottom is not. */
  z.strictObject({ shape: z.literal("under"), low: z.null(), high: z.number() }),
]);
export type Value = z.infer<typeof value>;
const recordSchema = z.strictObject({
  id: text,
  method: z.enum(METHOD_IDS),
  /** "condoms.external". Null when the source does not tell kinds apart. */
  variant: text.nullable(),
  outcome: z.literal("pregnancy"),
  basis: z.enum(["typical", "correct"]),
  horizon: z.enum(["first-year", "ten-years", "one-event"]),
  population: text,
  denominator: z.number().positive(),
  value,
  /** Exactly what the source prints. */
  words: text,
  source: text,
  at: text,
  /** "shown" is what people see. "other" is kept so a reviewer can see who disagrees. */
  use: z.enum(["shown", "other"]),
  note: text.nullable(),
  review,
});
export type NumberRecord = z.infer<typeof recordSchema>;
export const numbersSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    version: text,
    date: z.iso.date(),
    status: z.enum(["draft", "in-review", "approved"]),
    publishable: z.boolean(),
    reviewedBy: text.nullable(),
    reviewedAt: z.iso.date().nullable(),
    notes: text,
    sources: z.record(z.string(), z.strictObject({ title: text, publisher: text, url: z.url().nullable(), date: z.iso.date().nullable(), jurisdiction: text })),
    records: z.array(recordSchema),
    /** What using it correctly means, or why a method has only one figure. */
    correctUse: z.partialRecord(z.enum(METHOD_IDS), z.strictObject({ text, sources: z.array(z.strictObject({ key: text, at: text })).min(1), review })),
  })
  .superRefine(({ records, sources, correctUse }, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", path: ["records"], message });
    if (new Set(records.map((r) => r.id)).size !== records.length) issue("has a repeated ID");
    const seen = new Set<string>();
    for (const r of records) {
      if (!sources[r.source]) issue(`${r.id} names an unknown source, ${r.source}`);
      if (r.value.low !== null && r.value.low > r.value.high) issue(`${r.id} runs backwards`);
      if (r.value.high > r.denominator) issue(`${r.id} counts more pregnancies than people`);
      if (r.use !== "shown") continue;
      const key = `${r.variant ?? r.method}.${r.basis}`;
      if (seen.has(key)) issue(`${key} is shown twice. One figure has to be chosen, never an average`);
      seen.add(key);
      if (r.horizon !== "first-year") issue(`${r.id} is shown as a first-year figure and is not one`);
      if (!correctUse[r.method]) issue(`${r.method} has a figure and no words about using it correctly`);
    }
  });
export type Numbers = z.infer<typeof numbersSchema>;

/** Reasons these cannot be shown to the public. Every shown figure needs its own approval. */
export const numbersBlockers = (n: Numbers): string[] => [
  ...(n.publishable ? [] : ["publishable is not true"]),
  ...(n.status === "approved" ? [] : [`status is "${n.status}"`]),
  ...(n.reviewedBy && n.reviewedAt ? [] : ["it has no reviewer or date"]),
  ...n.records.filter((r) => r.use === "shown" && (r.review.state !== "approved" || !r.review.reviewer || !r.review.date)).map((r) => `${r.id} is not approved`),
  ...Object.entries(n.correctUse).filter(([, c]) => c.review.state !== "approved" || !c.review.reviewer || !c.review.date).map(([m]) => `the words about using ${m} correctly are not approved`),
];
export const numbersLeft = (n: Numbers, withdrawn: { methods: readonly string[]; passages: readonly string[] } | null): Numbers =>
  withdrawn ? { ...n, records: n.records.filter((r) => !withdrawn.methods.includes(r.method) && !withdrawn.passages.includes(`number.${r.id}`)) } : n;

/** Whole thousandths, so 100 − 0.3 is 99.7 and never 99.70000000000001. */
const tidy = (n: number) => String(Math.round(n * 1000) / 1000);
/**
 * Pregnancies in the first year to "% effective". Only a first-year chance of
 * pregnancy can be turned round this way. Ranges and "under" turn over too.
 */
export function effectiveOf(r: Pick<NumberRecord, "value" | "denominator" | "horizon" | "outcome">): Value | null {
  if (r.horizon !== "first-year" || r.outcome !== "pregnancy") return null;
  const share = (n: number) => Math.round((100 - (n / r.denominator) * 100) * 1000) / 1000;
  const { value: v } = r;
  return v.shape === "under" ? { shape: "under", low: null, high: share(v.high) } : { shape: v.shape, low: share(v.high), high: share(v.low) };
}

export type Figure = {
  id: string;
  /** "93%", "99.6% to 99.9%" or "over 99%" */
  effective: string;
  /** "7%", for the same people counted the other way. */
  pregnant: string;
  /** "about 7 in 100 people", or "fewer than 1 in 100 people" */
  people: string;
  source: Cited;
  /** Published pages that give the same figure. Empty when none that was read does. */
  matches: Cited[];
};
type Cited = { title: string; publisher: string; url: string | null; date: string | null; at: string; words: string };
export type Effect = {
  method: MethodId;
  variant: string | null;
  /** "External condoms", when a method has more than one. */
  label: string | null;
  typical: Figure;
  /** Null when one figure says it all, as for something that stays in place. */
  correct: Figure | null;
  /** What using it correctly means here, or why there is one figure. */
  means: string;
};
export type Effects = Partial<Record<MethodId, Effect[]>>;

const same = (a: Value, b: Value) => a.shape === b.shape && a.low === b.low && a.high === b.high;
/** "0.5" agrees with "under 1". Nothing else counts as agreeing except the same figure. */
const agrees = (shown: Value, other: Value) => same(shown, other) || (shown.shape === "under" && other.shape === "about" && other.high < shown.high);

const LABELS: Record<string, string> = { "condoms.external": "External condoms", "condoms.internal": "Internal condoms" };

function figure(r: NumberRecord, n: Numbers): Figure {
  const turned = effectiveOf(r)!, { value: v } = r, percent = (x: number) => `${tidy((x / r.denominator) * 100)}%`;
  const cite = (x: NumberRecord): Cited => { const s = n.sources[x.source]; return { title: s.title, publisher: s.publisher, url: s.url, date: s.date, at: x.at, words: x.words }; };
  return {
    id: `number.${r.id}`,
    effective: turned.shape === "under" ? `over ${tidy(turned.high)}%` : turned.shape === "range" ? `${tidy(turned.low)}% to ${tidy(turned.high)}%` : `${tidy(turned.high)}%`,
    pregnant: v.shape === "under" ? `under ${percent(v.high)}` : v.shape === "range" ? `${percent(v.low)} to ${percent(v.high)}` : percent(v.high),
    people: v.shape === "under" ? `fewer than ${tidy(v.high)} in ${r.denominator} people` : v.high < 1 ? `fewer than 1 in ${r.denominator} people` : v.shape === "range" ? `about ${tidy(v.low)} to ${tidy(v.high)} in ${r.denominator} people` : `about ${tidy(v.high)} in ${r.denominator} people`,
    source: cite(r),
    matches: n.records.filter((x) => x !== r && x.use === "other" && x.method === r.method && x.variant === r.variant && x.basis === r.basis && n.sources[x.source].url && agrees(v, x.value)).map(cite),
  };
}

/** Published pages behind a figure: its own, or ones that give the same number. */
export const publishedFor = (f: Figure) => (f.source.url ? [f.source, ...f.matches] : f.matches).map((s) => ({ title: s.title, publisher: s.publisher, url: s.url!, date: s.date, at: s.at }));

/** What may be shown, by method. Worked out again each time, so a changed or withdrawn record changes everything at once. */
export function effectsOf(n: Numbers | null): Effects {
  if (!n) return {};
  const out: Effects = {};
  for (const r of n.records) {
    if (r.use !== "shown" || r.basis !== "typical") continue;
    const correct = n.records.find((c) => c.use === "shown" && c.basis === "correct" && c.method === r.method && c.variant === r.variant);
    (out[r.method] ??= []).push({ method: r.method, variant: r.variant, label: r.variant ? (LABELS[r.variant] ?? null) : null, typical: figure(r, n), correct: correct ? figure(correct, n) : null, means: n.correctUse[r.method]!.text });
  }
  return out;
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** "With typical use, about 7 in 100 people get pregnant in the first year." */
export const peopleLine = (e: Effect): string => (e.correct ? `With typical use, ${e.typical.people} get pregnant in the first year.` : `${cap(e.typical.people)} get pregnant in the first year.`);
export const TYPICAL_MEANS = "Typical use is how people really use it, including the odd mistake.";

/** Where sources disagree with the figure shown, for the reviewer. */
export function disagreements(n: Numbers) {
  return n.records
    .filter((r) => r.use === "shown")
    .map((shown) => ({ shown, others: n.records.filter((r) => r.use === "other" && r.method === shown.method && r.variant === shown.variant && r.basis === shown.basis).map((r) => ({ record: r, agrees: agrees(shown.value, r.value) })) }));
}
