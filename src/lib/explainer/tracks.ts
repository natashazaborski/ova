import { z } from "zod";
import type { Cue } from "./steps";

/**
 * Recorded narration. A track is used only when it is a real file, someone has
 * said where it came from, and its words are the caption's words. Nothing
 * else ever stands in for one.
 */
const text = z.string().trim().min(1);
const trackSchema = z.strictObject({
  /** A file name in content/drafts/audio. */
  file: z.string().regex(/^[a-z0-9.-]+\.(mp3|m4a|ogg|wav)$/),
  /** Who is speaking, or which service made it. */
  narrator: text,
  /** Why Ova may use it: a signed release, or the service's terms. */
  permission: text,
  /** The person who listened to this exact take, and when. */
  heardBy: text.nullable(),
  heardAt: z.iso.date().nullable(),
  /** SHA-256 of the script that was read. A changed caption retires the take. */
  script: z.string().regex(/^[0-9a-f]{64}$/),
  cues: z.array(z.strictObject({ step: text, start: z.number().min(0), end: z.number().positive() })).min(1),
});
export const tracksSchema = z.strictObject({ schemaVersion: z.literal(1), tracks: z.record(z.string(), trackSchema) });
export type Tracks = z.infer<typeof tracksSchema>;
export type Track = { src: string; cues: Cue[] };

/** The file name each recording should have. "a|b" cannot be a file name. */
export const trackFile = (id: string) => `${id.replace("|", "--")}.mp3`;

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
