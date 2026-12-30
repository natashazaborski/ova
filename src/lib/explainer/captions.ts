import { z } from "zod";
import { passageId } from "../content/passages";
import type { Library, Method } from "../content/schema";
import { parseBlocks, toSentences } from "../content/text";
import { EXPLAINERS, explainersFor } from "./registry";
import { fitToWords, type Explainer, type ExplainerStep } from "./steps";
import { readCues, type Track } from "./tracks";

const text = z.string().trim().min(1);

export const captionsSchema = z.object({
  schemaVersion: z.literal(1),
  status: z.enum(["draft", "in-review", "approved"]),
  reviewedBy: text.nullable(),
  reviewedAt: z.iso.date().nullable(),
  notes: text,
  references: z.record(z.string(), z.object({ title: text, publisher: text, url: z.url() })),
  entries: z.record(
    z.string(),
    z.object({
      /** "How the patch works" */
      title: text.optional(),
      description: text,
      references: z.array(text).min(1),
      steps: z.record(
        z.string(),
        z.object({
          name: text.max(30, "is too long for a step button"),
          caption: text.max(230, "is too long to follow in one step"),
          sources: z.array(z.object({ section: text, quote: text })).min(1),
          /** Named hormone changes. The cycle only. No numbers and no curves. */
          events: z.array(z.tuple([text, text])).optional(),
        }),
      ),
    }),
  ),
});
export type Captions = z.infer<typeof captionsSchema>;

export type ExplainerStepText = {
  id: string;
  caption: string;
  /** Keea's own sentences that support the caption, unedited. */
  passages: { text: string; passageId: string | null }[];
  events: [string, string][];
};
/** Timing from the registry, joined with draft text. Safe to hand to the page. */
export type ExplainerContent = Omit<Explainer, "steps"> & {
  steps: (ExplainerStep & { name: string })[];
  title: string;
  description: string;
  text: ExplainerStepText[];
  /** The recording, when there is one. Null means the player is silent. */
  track: Track | null;
  references: { title: string; publisher: string; url: string }[];
};

type Section = { heading: string; body: string };

function sectionsFor(explainer: Explainer, library: Library): Section[] {
  if (explainer.methodId === "cycle") {
    const deep = library.cycle["in-depth"];
    return [
      { heading: "simple", body: library.cycle.simple.intro },
      { heading: "in-depth", body: [deep.intro, ...Object.values(deep.sections)].join("\n\n") },
    ];
  }
  const method = library.methods.find((m) => m.id === explainer.methodId) as Method;
  return Object.entries(method.inDepth.sections).map(([heading, body]) => ({ heading, body }));
}

const sentencesOf = (body: string) => parseBlocks(body).flatMap((b) => (b.type === "list" ? b.items : [b.text]).flatMap(toSentences));

/** Joins one explanation to its captions. Throws with a clear reason if a source is missing. */
export function resolveExplainer(explainer: Explainer, captions: Captions, library: Library, track: Track | null = null): ExplainerContent {
  const entry = captions.entries[explainer.id];
  if (!entry) throw new Error(`Explainer "${explainer.id}" has no captions`);
  const sections = sectionsFor(explainer, library);
  const steps = explainer.steps.map((step): ExplainerStepText => {
    const draft = entry.steps[step.id];
    if (!draft) throw new Error(`Explainer "${explainer.id}" has no caption for step "${step.id}"`);
    return {
      id: step.id,
      caption: draft.caption,
      events: draft.events ?? [],
      passages: draft.sources.map(({ section, quote }) => {
        const body = sections.find((s) => s.heading === section)?.body;
        const list = body ? sentencesOf(body) : [];
        const index = list.findIndex((sentence) => sentence.includes(quote));
        if (index === -1) throw new Error(`Explainer "${explainer.id}", step "${step.id}": the guide does not say "${quote}" in "${section}"`);
        return { text: list[index], passageId: explainer.methodId === "cycle" ? null : passageId(explainer.methodId, section, index) };
      }),
    };
  });
  const cues = track && readCues(track.cues, explainer.steps.map((s) => s.id));
  const timed = fitToWords(explainer.steps, steps.map((s) => s.caption), cues);
  return {
    ...explainer,
    duration: timed[timed.length - 1].end,
    steps: timed.map((step) => ({ ...step, name: entry.steps[step.id].name })),
    title: entry.title ?? "How it works",
    description: entry.description,
    text: steps,
    track: cues ? track : null,
    references: entry.references.map((id) => {
      const reference = captions.references[id];
      if (!reference) throw new Error(`Explainer "${explainer.id}" names an unknown reference "${id}"`);
      return reference;
    }),
  };
}

type FindTrack = (id: string, script: string[]) => Track | null;
const withTrack = (e: Explainer, captions: Captions, library: Library, find?: FindTrack) =>
  resolveExplainer(e, captions, library, find?.(e.id, e.steps.map((s) => captions.entries[e.id]?.steps[s.id]?.caption ?? "")) ?? null);

export const resolveExplainersFor = (methodId: Explainer["methodId"], captions: Captions | null, library: Library, find?: FindTrack) =>
  captions ? explainersFor(methodId).map((e) => withTrack(e, captions, library, find)) : [];

export const resolveAll = (captions: Captions, library: Library) => EXPLAINERS.map((e) => resolveExplainer(e, captions, library));
