import type { MethodId } from "./ids";
import { SHARED_PARAGRAPHS, type GlossaryTerm, type Library, type Method } from "./schema";
import { stripBullet } from "./text";

/** The few fields a tile or picker needs. Keeps full guides off the client. */
export type MethodCard = {
  id: MethodId;
  title: string;
  summary: string;
  hormones: string;
};

export function toCard(method: Method): MethodCard {
  const { title, summary, hormoneFieldRaw } = method.displayDraft;
  return { id: method.id, title, summary, hormones: hormoneFieldRaw };
}

export function getCatalogue(library: Library): MethodCard[] {
  return [...library.methods].sort((a, b) => a.order - b.order).map(toCard);
}

export function getMethod(library: Library, id: string): Method | null {
  return library.methods.find((m) => m.id === id) ?? null;
}

export function getTerm(library: Library, term: string): GlossaryTerm | null {
  const wanted = term.trim().toLowerCase();
  return library.glossary.find((g) => g.term.toLowerCase() === wanted) ?? null;
}

export type SharedKey = keyof typeof SHARED_PARAGRAPHS;

export function getSharedGuidance(library: Library, key: SharedKey): string {
  const opening = SHARED_PARAGRAPHS[key];
  // parseLibrary has already checked that every paragraph exists.
  return library.sharedGuidance.intro.split(/\n{2,}/).find((p) => p.startsWith(opening)) ?? "";
}

/** Every pro or con that mentions STIs, word for word. */
export function getStiNotes(method: Method): string[] {
  return [...method.displayDraft.pros, ...method.displayDraft.cons].filter((l) => /\bSTI\b/.test(l)).map(stripBullet);
}
