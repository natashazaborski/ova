import "server-only";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { captionsSchema, type Captions } from "../explainer/captions";
import { ContentError, parseLibrary, releaseBlockers, type Library } from "./schema";

export type LoadedLibrary = { stage: "draft" | "reviewed"; library: Library };

function readReviewed(): LoadedLibrary | null {
  const file = path.join(process.cwd(), "content", "reviewed", "library.json");
  if (!existsSync(file)) return null;
  const library = parseLibrary(JSON.parse(readFileSync(file, "utf8")), "content/reviewed/library.json");
  const blockers = releaseBlockers(library);
  // Failing loudly here fails the build, so unapproved text cannot ship.
  if (blockers.length > 0) throw new ContentError("content/reviewed/library.json", blockers);
  return { stage: "reviewed", library };
}

/**
 * The only door to educational content.
 *
 * The draft is read in local development only. The bundler replaces
 * NODE_ENV, so the draft branch is removed from production output.
 * Returns null when there is nothing this environment may show.
 */
export const getLibrary = cache((): LoadedLibrary | null => {
  if (process.env.NODE_ENV === "development") {
    const file = path.join(process.cwd(), "content", "drafts", "Ova-Content-Draft.json");
    if (existsSync(file)) {
      const library = parseLibrary(JSON.parse(readFileSync(file, "utf8")), "content/drafts/Ova-Content-Draft.json");
      return { stage: "draft", library };
    }
  }
  return readReviewed();
});

/**
 * Draft captions for the animations. Development only, like the draft
 * guides. The animations stay off the public site until both are reviewed.
 */
export const getExplainerCaptions = cache((): Captions | null => {
  if (process.env.NODE_ENV === "development") {
    const file = path.join(process.cwd(), "content", "drafts", "Ova-Explainer-Captions.json");
    if (existsSync(file)) return captionsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  }
  return null;
});
