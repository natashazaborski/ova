/** Every narration script, read through the app's own code so it is exactly what the player will show. */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { openApp } from "../review/load.mjs";

export const DIR = path.join(process.cwd(), "content", "drafts", "audio");
export const TRACKS = path.join(DIR, "tracks.json");
export const hash = (lines) => createHash("sha256").update(lines.join("\n")).digest("hex");
/** "a|b" cannot be a file name. */
export const slug = (id) => id.replace("|", "--");

export async function readScripts() {
  const app = await openApp();
  try {
    const [{ EXPLAINERS }, { pairStory, pairKey }] = await Promise.all(["src/lib/explainer/registry.ts", "src/lib/content/pairs.ts"].map(app.load));
    const json = (f) => JSON.parse(readFileSync(path.join("content", "drafts", f), "utf8"));
    const plain = json("Ova-Plain-English.v1.json"), library = json("Ova-Content-Draft.json");
    const films = EXPLAINERS.map((e) => {
      const entry = plain.captions.entries[e.id];
      return { id: e.id, kind: e.level === "science" ? "science" : "guide", methods: [e.methodId], title: entry.title, beats: e.steps.map((s) => ({ step: s.id, say: entry.steps[s.id].caption })) };
    });
    const ids = [...library.methods].sort((a, b) => a.order - b.order).map((m) => m.id);
    const pairs = new Map();
    for (const a of ids) for (const b of ids) {
      if (a >= b || !plain.compare.fragments[a] || !plain.compare.fragments[b]) continue;
      const key = pairKey(plain, library, a, b), story = pairStory(plain, library, a, b);
      if (story) pairs.set(key, { id: key, kind: "comparison", methods: [story.a, story.b], title: story.film.title, beats: story.film.text.map((t) => ({ step: t.id, say: t.caption })) });
    }
    return { version: plain.version, scripts: [...films, ...pairs.values()] };
  } finally {
    await app.close();
  }
}

export const readTracks = () => (existsSync(TRACKS) ? JSON.parse(readFileSync(TRACKS, "utf8")).tracks : {});

/** What stands between a script and a take that says it. Null when it is ready to play. */
export function wrongWith(script, track) {
  if (!track) return "missing";
  if (track.script !== hash(script.beats.map((b) => b.say))) return "script changed";
  if (!existsSync(path.join(DIR, track.file))) return "file not found";
  return null;
}
