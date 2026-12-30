import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav" };

/**
 * Serves unreviewed narration to the local draft only. Production always
 * answers 404. The player fetches the whole file, so it can seek anywhere.
 */
export async function GET(_request: Request, { params }: RouteContext<"/draft-audio/[file]">) {
  const { file } = await params;
  const type = /^[a-z0-9.-]+\.(mp3|m4a|ogg|wav)$/.exec(file)?.[1];
  if (process.env.NODE_ENV === "development" && type) {
    try {
      const bytes = await readFile(path.join(process.cwd(), "content", "drafts", "audio", file));
      return new Response(new Uint8Array(bytes), { headers: { "content-type": TYPES[type], "cache-control": "no-cache" } });
    } catch {
      // Not recorded yet. content/narration.md lists what is missing.
    }
  }
  return new Response("Not found", { status: 404 });
}
