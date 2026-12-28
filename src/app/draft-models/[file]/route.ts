import { readFile } from "node:fs/promises";
import path from "node:path";

const FILES = new Set(["anatomy.glb", "device-copper.glb", "device-hormonal.glb"]);

/**
 * Serves the unreviewed teaching models to the local draft only. They live
 * outside the public folder, and production always answers 404.
 */
export async function GET(_request: Request, { params }: RouteContext<"/draft-models/[file]">) {
  const { file } = await params;
  if (process.env.NODE_ENV === "development" && FILES.has(file)) {
    try {
      const bytes = await readFile(path.join(process.cwd(), "content", "drafts", "models", file));
      return new Response(new Uint8Array(bytes), { headers: { "content-type": "model/gltf-binary", "cache-control": "no-cache" } });
    } catch {
      // Not built yet. `npm run models` creates it.
    }
  }
  return new Response("Not found", { status: 404 });
}
