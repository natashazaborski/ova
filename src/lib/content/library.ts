import "server-only";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { cache } from "react";
import { resolveExplainersFor, type Captions } from "../explainer/captions";
import { tracksSchema, type Track, type Tracks } from "../explainer/tracks";
import type { MethodId } from "./ids";
import { plainBlockers, plainSchema, type Plain } from "./plain";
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

/** Captions for the animations. They ship with the plain layer, or not at all. */
export const getExplainerCaptions = cache((): Captions | null => (process.env.NODE_ENV === "development" ? (getPlain()?.captions ?? null) : null));

/** Recordings that exist, are allowed, and still match their script. */
const getTracks = cache((): Tracks | null => {
  if (process.env.NODE_ENV !== "development") return null;
  const file = draftFile("audio", "tracks.json");
  return existsSync(file) ? tracksSchema.parse(JSON.parse(readFileSync(file, "utf8"))) : null;
});
export const scriptHash = (lines: string[]) => createHash("sha256").update(lines.join("\n")).digest("hex");
export function findTrack(id: string, script: string[]): Track | null {
  const track = getTracks()?.tracks[id];
  // A take nobody has listened to, or one that says something else, stays silent.
  if (!track?.heardBy || track.script !== scriptHash(script) || !existsSync(draftFile("audio", track.file))) return null;
  return { src: `/draft-audio/${track.file}`, cues: track.cues };
}

/** One method's animations, ready for the page. */
export const getExplainers = (methodId: MethodId | "cycle", library: Library) => resolveExplainersFor(methodId, getExplainerCaptions(), library, findTrack);
