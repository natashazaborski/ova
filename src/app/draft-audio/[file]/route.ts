import { readFile } from "node:fs/promises";
import path from "node:path";

const TYPES: Record<string, string> = { mp3: "audio/mpeg", m4a: "audio/mp4", ogg: "audio/ogg", wav: "audio/wav" };

/**
 * Serves unreviewed narration to the local draft only. Production always
 * answers 404. It answers for part of a file too, because Safari will not play
 * one without that, and no browser can skip ahead without it.
 */
export async function GET(request: Request, { params }: RouteContext<"/draft-audio/[file]">) {
  const { file } = await params;
  const type = /^[a-z0-9.-]+\.(mp3|m4a|ogg|wav)$/.exec(file)?.[1];
  if (process.env.NODE_ENV === "development" && type) {
    try {
      const bytes = await readFile(path.join(process.cwd(), "content", "drafts", "audio", file)), size = bytes.length;
      const headers = { "content-type": TYPES[type], "cache-control": "no-cache", "accept-ranges": "bytes" };
      const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("range") ?? "");
      if (!range || (!range[1] && !range[2])) return new Response(new Uint8Array(bytes), { headers: { ...headers, "content-length": String(size) } });
      const from = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      const to = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      if (from > to || from >= size) return new Response(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
      return new Response(new Uint8Array(bytes.subarray(from, to + 1)), { status: 206, headers: { ...headers, "content-range": `bytes ${from}-${to}/${size}`, "content-length": String(to - from + 1) } });
    } catch {
      // Not recorded yet. `npm run generate:audio` makes what is missing.
    }
  }
  return new Response("Not found", { status: 404 });
}
