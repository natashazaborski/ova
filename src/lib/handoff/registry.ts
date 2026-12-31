import "server-only";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { MethodId } from "../content/ids";
import { getLibrary } from "../content/library";
import type { Library } from "../content/schema";
import { publicOrigin } from "./links";
import { blockersFor, releaseSchema, todayInOntario, type Blocker, type Release } from "./release";

const folder = () => path.join(process.cwd(), "content", "reviewed");
const LIBRARY = "library.json", RELEASE = "take-home.json";

export type Verdict = { blockers: Blocker[]; library: Library | null; release: Release | null };

/**
 * Asked every time, by the preview and by the page a patient opens. Read from
 * disk each time, so withdrawing a guide works at once. Any doubt means no.
 */
export function judge(ids: MethodId[]): Verdict {
  const no: Verdict = { blockers: [{ code: "no-release" }], library: null, release: null };
  try {
    const loaded = getLibrary();
    // Drafts can be shown in the room, never handed over.
    if (loaded?.stage !== "reviewed" || !existsSync(path.join(folder(), RELEASE))) return no;
    const release = releaseSchema.parse(JSON.parse(readFileSync(path.join(folder(), RELEASE), "utf8")));
    const hash = createHash("sha256").update(readFileSync(path.join(folder(), LIBRARY))).digest("hex");
    // Taken back in withdrawn.json, which every page and answer obeys too.
    const gone = ids.filter((id) => !loaded.library.methods.some((m) => m.id === id)).map((methodId): Blocker => ({ code: "withdrawn", methodId }));
    const blockers = blockersFor(ids, release, hash, todayInOntario());
    return { blockers: [...blockers, ...gone.filter((g) => !blockers.some((b) => b.methodId === g.methodId))], library: loaded.library, release };
  } catch {
    return no;
  }
}

export const configuredOrigin = () => publicOrigin(process.env.OVA_PUBLIC_ORIGIN);
