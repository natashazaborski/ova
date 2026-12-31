import "server-only";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { resolveExplainersFor, type Captions } from "../explainer/captions";
import { trackFor, tracksSchema, type Track, type Tracks } from "../explainer/tracks";
import { factsBlockers, factsLeft, factsSchema, type Facts } from "../ask/facts";
import { numbersBlockers, numbersLeft, numbersSchema, type Numbers } from "./effectiveness";
import type { MethodId } from "./ids";
import { plainBlockers, plainSchema, type Plain } from "./plain";
import { ContentError, parseLibrary, releaseBlockers, withdrawnSchema, withoutWithdrawn, type Library, type Withdrawn } from "./schema";

export type LoadedLibrary = { stage: "draft" | "reviewed"; library: Library };

/** Read fresh each time. A file that cannot be understood stops the site, because it may name something unsafe. */
export function getWithdrawn(): Withdrawn | null {
  const file = path.join(process.cwd(), "content", "reviewed", "withdrawn.json");
  return existsSync(file) ? withdrawnSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : null;
}

function readReviewed(): LoadedLibrary | null {
  const file = path.join(process.cwd(), "content", "reviewed", "library.json");
  if (!existsSync(file)) return null;
  const library = parseLibrary(JSON.parse(readFileSync(file, "utf8")), "content/reviewed/library.json");
  const blockers = releaseBlockers(library);
  // Failing loudly here fails the build, so unapproved text cannot ship.
  if (blockers.length > 0) throw new ContentError("content/reviewed/library.json", blockers);
  return { stage: "reviewed", library: withoutWithdrawn(library, getWithdrawn()) };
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

const draftFile = (...name: string[]) => path.join(process.cwd(), "content", "drafts", ...name);

/**
 * The plain-English layer people read first. Development only while it is a
 * draft. The public build has no copy of it until it is reviewed and moved to
 * content/reviewed, and the loader refuses one that is not approved.
 */
export const getPlain = cache((): Plain | null => {
  if (process.env.NODE_ENV === "development") {
    const file = draftFile("Ova-Plain-English.v1.json");
    if (existsSync(file)) return plainSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  }
  const file = path.join(process.cwd(), "content", "reviewed", "plain.json");
  if (!existsSync(file)) return null;
  const plain = plainSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const blockers = plainBlockers(plain);
  if (blockers.length > 0) throw new ContentError("content/reviewed/plain.json", blockers);
  return plain;
});

/** What Ask Ova may put in its own words. Held to the same bar as the guides. */
export const getFacts = cache((): Facts | null => {
  if (process.env.NODE_ENV === "development") {
    const file = draftFile("Ova-Facts.v1.json");
    if (existsSync(file)) return factsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  }
  const file = path.join(process.cwd(), "content", "reviewed", "facts.json");
  if (!existsSync(file)) return null;
  const facts = factsSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const blockers = factsBlockers(facts);
  if (blockers.length > 0) throw new ContentError("content/reviewed/facts.json", blockers);
  return factsLeft(facts, getWithdrawn());
});

/** How well each method works. Held to the same bar as the guides, figure by figure. */
export const getNumbers = cache((): Numbers | null => {
  if (process.env.NODE_ENV === "development") {
    const file = draftFile("Ova-Effectiveness.v1.json");
    if (existsSync(file)) return numbersSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  }
  return getReviewedNumbers();
});
/** Approved figures only, even in development. For anything handed to a patient. */
export const getReviewedNumbers = cache((): Numbers | null => {
  const file = path.join(process.cwd(), "content", "reviewed", "effectiveness.json");
  if (!existsSync(file)) return null;
  const numbers = numbersSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  const blockers = numbersBlockers(numbers);
  if (blockers.length > 0) throw new ContentError("content/reviewed/effectiveness.json", blockers);
  return numbersLeft(numbers, getWithdrawn());
});

/** Captions for the animations. They ship with the plain layer, or not at all. */
export const getExplainerCaptions = cache((): Captions | null => (process.env.NODE_ENV === "development" ? (getPlain()?.captions ?? null) : null));

/** Recordings that exist, are allowed, and still match their script. */
const getTracks = cache((): Tracks | null => {
  if (process.env.NODE_ENV !== "development") return null;
  const file = draftFile("audio", "tracks.json");
  return existsSync(file) ? tracksSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : null;
});
export const scriptHash = (lines: string[]) => createHash("sha256").update(lines.join("\n")).digest("hex");
export const findTrack = (id: string, script: string[]): Track | null => trackFor(getTracks(), id, scriptHash(script), (file) => existsSync(draftFile("audio", file)), process.env.NODE_ENV !== "development");

/** One method's animations, ready for the page. */
export const getExplainers = (methodId: MethodId | "cycle", library: Library) => resolveExplainersFor(methodId, getExplainerCaptions(), library, findTrack);
