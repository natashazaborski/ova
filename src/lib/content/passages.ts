import { VISUALS, type SectionId, type TargetId, type ViewId } from "../visual/registry";
import type { Method } from "./schema";
import { parseBlocks, toSentences } from "./text";

/** Stable ID for one sentence: method, source heading, position. */
export const passageId = (methodId: string, heading: string, index: number) =>
  `${methodId}.${heading.toLowerCase().replace(/[^a-z]+/g, "-")}.${index}`;

export type ResolvedTarget = {
  id: TargetId;
  name: string;
  action: string;
  view: ViewId;
  section: SectionId;
  source: string;
  passageId: string | null;
  /** The guide's own sentence, unedited. Null when the guide has none. */
  passage: string | null;
};

export function listSentences(markdown: string): string[] {
  return parseBlocks(markdown).flatMap((b) => (b.type === "list" ? b.items : [b.text]).flatMap(toSentences));
}

export function resolveTargets(method: Method): ResolvedTarget[] {
  return VISUALS[method.id].targets.map(({ find, source, ...target }) => {
    const sentences = listSentences(method.inDepth.sections[source]);
    const index = sentences.findIndex((s) => find.test(s));
    return {
      ...target,
      source,
      passageId: index === -1 ? null : passageId(method.id, source, index),
      passage: sentences[index] ?? null,
    };
  });
}
