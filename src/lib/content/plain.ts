import { z } from "zod";
import { captionsSchema } from "../explainer/captions";
import { METHOD_IDS, type MethodId } from "./ids";
import type { Library } from "./schema";

/**
 * The plain-English layer: what people read first. It sits on top of the
 * professional guides, which stay as they were written and stay reachable.
 * Every claim here still needs clinical review.
 */
const text = z.string().trim().min(1);
const guideSchema = z.strictObject({
  title: text,
  summary: text,
  like: text,
  tricky: text,
  /** The answer to "How does it prevent pregnancy?" */
  how: text,
  compareWith: z.enum(METHOD_IDS).nullable(),
  /** "the patch", for the middle of a sentence. */
  the: text,
  shorter: text,
  why: text,
  delivery: text,
  periods: text,
  use: z.array(text).min(1),
});
const termSchema = z.strictObject({
  aliases: z.array(text),
  whatItIs: text,
  whatItDoes: text.nullable(),
  here: z.partialRecord(z.enum(METHOD_IDS), text),
  /** Animation steps that show it, best first. */
  show: z.array(text),
  from: z.enum(["companion", "added", "original"]),
});
export const CRITERIA = ["routine", "procedure", "periods", "hormones"] as const;
export type Criterion = (typeof CRITERIA)[number];
const source = z.strictObject({ section: text, quote: text });
const fragment = z.strictObject({ key: text, say: text, sources: z.array(source).min(1) });
const byCriterion = <T extends z.ZodType>(value: T) => z.strictObject({ routine: value, procedure: value, periods: value, hormones: value });
const beat = z.strictObject({ id: text, criterion: z.enum([...CRITERIA, "delivery-a", "delivery-b", "recap"]), name: text, say: text, /** Pictures to use here instead of the usual ones. */ a: text.optional(), b: text.optional() });

export const plainSchema = z.strictObject({
  schemaVersion: z.literal(1),
  version: text,
  date: z.iso.date(),
  locale: text,
  status: z.enum(["draft", "in-review", "approved"]),
  publishable: z.boolean(),
  reviewedBy: text.nullable(),
  reviewedAt: z.iso.date().nullable(),
  basedOn: z.array(text),
  guides: z.record(z.enum(METHOD_IDS), guideSchema),
  glossary: z.record(z.string(), termSchema),
  captions: captionsSchema,
  compare: z.strictObject({
    lenses: byCriterion(text),
    lead: byCriterion(text),
    fragments: z.partialRecord(z.enum(METHOD_IDS), byCriterion(fragment)),
    same: byCriterion(z.record(z.string(), text)),
    scripts: z.record(z.string(), z.strictObject({ takeaway: text, question: text, beats: z.array(beat).min(3) })),
    recap: text,
  }),
});
export type Plain = z.infer<typeof plainSchema>;
export type PlainGuide = Plain["guides"][MethodId];
export type PlainBeat = z.infer<typeof beat>;

/** One word the reader can open. Plain words first, the science one tap away. */
export type TermEntry = {
  id: string;
  aliases: string[];
  whatItIs: string;
  whatItDoes: string | null;
  here: Partial<Record<MethodId, string>>;
  show: string[];
  scientific: string | null;
};

export function termEntries(plain: Plain, library: Library): TermEntry[] {
  return Object.entries(plain.glossary).map(([id, { aliases, whatItIs, whatItDoes, here, show }]) => {
    const names = [id, ...aliases].map((n) => n.toLowerCase());
    return { id, aliases, whatItIs, whatItDoes, here, show, scientific: library.glossary.find((g) => names.includes(g.term.toLowerCase()))?.scientific ?? null };
  });
}

/** Reasons this layer cannot be shown to the public. */
export const plainBlockers = (p: Plain): string[] => [
  ...(p.publishable ? [] : ["publishable is not true"]),
  ...(p.status === "approved" ? [] : [`status is "${p.status}"`]),
  ...(p.reviewedBy && p.reviewedAt ? [] : ["it has no reviewer or date"]),
];
