import { z } from "zod";
import { METHOD_IDS } from "./ids";

export const SIMPLE_SECTIONS = [
  "Pros",
  "Cons",
  "Good to know (warnings)",
  "Who should check first",
  "Effect on your cycle",
] as const;

export const IN_DEPTH_SECTIONS = [
  "How it works",
  "What happens in your body",
  "Why side effects happen",
  "The numbers",
  "Want to read more",
  "Effect on your cycle",
] as const;

const EXPECTED_GLOSSARY_TERMS = 27;
const EXPECTED_SOURCE_FILES = 26;

const text = z.string().trim().min(1, "is empty");
const bullet = z.string().startsWith("- ", 'must start with "- "');

const guide = <const H extends readonly string[]>(headings: H) =>
  z.object({
    file: text,
    heading: text,
    intro: z.string(),
    sections: z.strictObject(
      Object.fromEntries(headings.map((h) => [h, text])) as Record<H[number], typeof text>,
    ),
  });

const methodSchema = z.object({
  id: z.enum(METHOD_IDS),
  order: z.number().int().positive(),
  status: z.enum(["draft", "in-review", "approved"]),
  reviewedBy: text.nullable(),
  reviewedAt: z.iso.date().nullable(),
  route: text,
  proposedScene: text,
  comparisonMode: z.enum([
    "annual-typical-use",
    "separate-variants",
    "event-only",
    "separate-time-horizons",
  ]),
  displayDraft: z.object({
    title: text,
    summary: text,
    hormoneFieldRaw: text,
    annualTypicalUseRaw: text,
    pros: z.array(bullet).min(1),
    cons: z.array(bullet).min(1),
  }),
  simple: guide(SIMPLE_SECTIONS),
  inDepth: guide(IN_DEPTH_SECTIONS),
});

const cycleSchema = z.object({
  file: text,
  heading: text,
  intro: text,
  sections: z.record(z.string(), text),
});

/** Each shared paragraph is found by its opening words, never by position. */
export const SHARED_PARAGRAPHS = {
  frequency: "How often:",
  emergency: "GET EMERGENCY CARE",
  medicines: "Some seizure and HIV medicines",
  missedUse: "Missed or late",
  sti: "Most methods do not protect against STIs",
  disclaimer: "General education",
  editorialNote: "Review note:",
} as const;

export const librarySchema = z
  .object({
    schemaVersion: z.literal(1),
    locale: text,
    status: z.enum(["draft", "in-review", "approved"]),
    publishable: z.boolean(),
    clinicalReview: z.unknown(),
    methods: z.array(methodSchema),
    cycle: z.object({ simple: cycleSchema, "in-depth": cycleSchema }),
    sharedGuidance: z.object({ file: text, heading: text, intro: text }),
    glossary: z.array(z.object({ term: text, simple: text, scientific: text })),
    sourceHashes: z.record(z.string(), z.string().regex(/^[0-9a-f]{64}$/, "is not a SHA-256 hash")),
  })
  .superRefine((library, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message });

    const ids = library.methods.map((m) => m.id);
    for (const id of METHOD_IDS) {
      const count = ids.filter((x) => x === id).length;
      if (count === 0) issue(["methods"], `is missing the "${id}" guide`);
      if (count > 1) issue(["methods"], `has ${count} guides with the ID "${id}"`);
    }

    const terms = new Set(library.glossary.map((g) => g.term.toLowerCase()));
    if (terms.size !== library.glossary.length) issue(["glossary"], "has a repeated term");
    if (terms.size !== EXPECTED_GLOSSARY_TERMS)
      issue(["glossary"], `has ${terms.size} distinct terms, expected ${EXPECTED_GLOSSARY_TERMS}`);

    const files = Object.keys(library.sourceHashes);
    if (files.length !== EXPECTED_SOURCE_FILES)
      issue(["sourceHashes"], `has ${files.length} files, expected ${EXPECTED_SOURCE_FILES}`);

    const requireHash = (path: (string | number)[], file: string) => {
      if (!(file in library.sourceHashes)) issue(path, `"${file}" has no entry in sourceHashes`);
    };
    requireHash(["cycle", "simple", "file"], library.cycle.simple.file);
    requireHash(["cycle", "in-depth", "file"], library.cycle["in-depth"].file);
    requireHash(["sharedGuidance", "file"], library.sharedGuidance.file);

    library.methods.forEach((m, i) => {
      requireHash(["methods", i, "simple", "file"], m.simple.file);
      requireHash(["methods", i, "inDepth", "file"], m.inDepth.file);
      if (m.displayDraft.title !== m.simple.heading)
        issue(["methods", i, "displayDraft", "title"], "does not match the simple guide heading");
      for (const [field, heading] of [["pros", "Pros"], ["cons", "Cons"]] as const) {
        if (m.displayDraft[field].join("\n") !== m.simple.sections[heading])
          issue(["methods", i, "displayDraft", field], `does not match the "${heading}" section`);
      }
    });

    const shared = library.sharedGuidance.intro.split(/\n{2,}/);
    for (const opening of Object.values(SHARED_PARAGRAPHS)) {
      if (!shared.some((p) => p.startsWith(opening)))
        issue(["sharedGuidance", "intro"], `has no paragraph starting "${opening}"`);
    }
  });

export type Library = z.infer<typeof librarySchema>;
export type Method = Library["methods"][number];
export type GlossaryTerm = Library["glossary"][number];

export class ContentError extends Error {
  constructor(source: string, problems: string[]) {
    super(`${source} has ${problems.length} problem(s):\n${problems.map((p) => `  - ${p}`).join("\n")}`);
    this.name = "ContentError";
  }
}

/** Validates a library and names every problem with the place to fix it. */
export function parseLibrary(input: unknown, source = "Content file"): Library {
  const result = librarySchema.safeParse(input);
  if (result.success) return result.data;

  const methods = (input as { methods?: { id?: string }[] } | null)?.methods;
  throw new ContentError(
    source,
    result.error.issues.map((issue) => {
      const path = [...issue.path];
      let where = "";
      if (path[0] === "methods" && typeof path[1] === "number") {
        where = `method "${methods?.[path[1]]?.id ?? path[1]}" › `;
        path.splice(0, 2);
      }
      return `${where}${path.join(" › ") || "file"}: ${issue.message}`;
    }),
  );
}

/** The bar for anything public. Returns the reasons a library cannot ship. */
export function releaseBlockers(library: Library): string[] {
  const blockers: string[] = [];
  if (!library.publishable) blockers.push("publishable is not true");
  if (library.status !== "approved") blockers.push(`status is "${library.status}", not "approved"`);
  if (!library.clinicalReview) blockers.push("clinicalReview is empty");
  for (const m of library.methods) {
    if (m.status !== "approved") blockers.push(`method "${m.id}": status is "${m.status}"`);
    if (!m.reviewedBy) blockers.push(`method "${m.id}": reviewedBy is empty`);
    if (!m.reviewedAt) blockers.push(`method "${m.id}": reviewedAt is empty`);
  }
  return blockers;
}

/**
 * Things taken back after approval, by a person: `content/reviewed/withdrawn.json`.
 * It is read apart from the library, so taking something back needs no edit
 * to approved wording and leaves every other approval alone.
 */
export const withdrawnSchema = z.strictObject({
  schemaVersion: z.literal(1),
  /** Whole guides. */
  methods: z.array(z.enum(METHOD_IDS)),
  /** Single passages, by the ID in the review files. Ask Ova stops using them. */
  passages: z.array(text),
  decidedBy: text,
  decidedAt: z.iso.date(),
});
export type Withdrawn = z.infer<typeof withdrawnSchema>;

/** A withdrawn guide is gone from every page, answer and handout at once. */
export const withoutWithdrawn = (library: Library, withdrawn: Withdrawn | null): Library =>
  withdrawn ? { ...library, methods: library.methods.filter((m) => !withdrawn.methods.includes(m.id)) } : library;
