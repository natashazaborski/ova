import { z } from "zod";
import type { Cue } from "./steps";

/**
 * Recorded narration. A track is used only when it is a real file, someone has
 * said where it came from, and its words are the caption's words. Nothing
 * else ever stands in for one. `npm run generate:audio` writes the list.
 */
const text = z.string().trim().min(1);
const trackSchema = z.strictObject({
  /** A file name in content/drafts/audio. */
  file: z.string().regex(/^[a-z0-9.-]+\.(mp3|m4a|ogg|wav)$/),
  /** Who is speaking, or which service made it. */
  narrator: text,
  /** Why Ova may use it: a signed release, or the service's terms. */
  permission: text,
  /** The computer voice and how it was run. Null for a person. */
  voice: text.nullable(),
  speed: z.number().positive().nullable(),
  model: text.nullable(),
  language: text,
  /** Changes when the words, the voice or the way it was made change. It is in the file name, so no browser keeps an old take. */
  revision: text,
  duration: z.number().positive(),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  /** The person who listened to this exact take, and when. Never filled in by a program. */
  heardBy: text.nullable(),
  heardAt: z.iso.date().nullable(),
  /** SHA-256 of the script that was read. A changed caption retires the take. */
  script: z.string().regex(/^[0-9a-f]{64}$/),
  cues: z.array(z.strictObject({ step: text, start: z.number().min(0), end: z.number().positive() })).min(1),
});
export const tracksSchema = z.strictObject({ schemaVersion: z.literal(2), scriptVersion: text, tracks: z.record(z.string(), trackSchema) });
export type Tracks = z.infer<typeof tracksSchema>;
export type Track = { src: string; cues: Cue[]; /** A person has listened to it. */ heard: boolean; /** A computer-made voice. */ computer: boolean };

/**
 * The recording for one film, or nothing. It has to say these exact words, and
 * be there. One nobody has listened to still plays in a private build, so that
 * somebody can. A public build needs a person's name on it.
 */
export function trackFor(tracks: Tracks | null, id: string, scriptHash: string, there: (file: string) => boolean, isPublic: boolean): Track | null {
  const track = tracks?.tracks[id];
  if (!track || track.script !== scriptHash || !there(track.file)) return null;
  if (isPublic && !(track.heardBy && track.heardAt)) return null;
  return { src: `/draft-audio/${track.file}`, cues: track.cues, heard: track.heardBy !== null, computer: track.voice !== null };
}

/** The cues, if they cover exactly these steps in order. */
export function readCues(cues: Cue[], steps: string[]): Cue[] | null {
  if (cues.length !== steps.length) return null;
  let last = 0;
  for (const [i, cue] of cues.entries()) {
    if (cue.step !== steps[i] || cue.start < last || cue.end <= cue.start) return null;
    last = cue.end;
  }
  return cues;
}
