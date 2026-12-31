import { statSync } from "node:fs";
import path from "node:path";
import { connection } from "next/server";
import { buildCorpus } from "@/lib/ask/corpus";
import { groqSettings, writeWithGroq } from "@/lib/ask/groq";
import { createLimiter } from "@/lib/ask/limit";
import { respond, type Loaded } from "@/lib/ask/respond";
import { askRequestSchema, type AskStatus } from "@/lib/ask/types";
import { withFigures } from "@/lib/ask/facts";
import { effectsOf } from "@/lib/content/effectiveness";
import { getExplainerCaptions, getFacts, getLibrary, getNumbers, getPlain, getWithdrawn } from "@/lib/content/library";
import { voiceSettings } from "@/lib/voice/transcribe";
import { getSharedGuidance } from "@/lib/content/selectors";

/** A question and the last few answers fit. */
const MAX_BYTES = 12_288;
const PRIVATE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const questions = createLimiter(60, 60_000);
const outside = createLimiter(20, 60_000);

/**
 * Building the library takes work, and a chat asks often. It is kept until one
 * of its files changes, so a withdrawal still counts from the next question.
 */
const FILES = [["drafts", "Ova-Content-Draft.json"], ["drafts", "Ova-Plain-English.v1.json"], ["drafts", "Ova-Facts.v1.json"], ["drafts", "Ova-Effectiveness.v1.json"], ["reviewed", "effectiveness.json"], ["reviewed", "library.json"], ["reviewed", "plain.json"], ["reviewed", "facts.json"], ["reviewed", "withdrawn.json"]];
let kept: { stamp: string; loaded: Loaded } | null = null;
function load(): Loaded {
  const stamp = FILES.map((f) => statSync(path.join(process.cwd(), "content", ...f), { throwIfNoEntry: false })?.mtimeMs ?? 0).join();
  if (kept?.stamp === stamp) return kept.loaded;
  // Read first. If a file is bad this throws, and nothing old is used in its place.
  kept = null;
  const library = getLibrary(), facts = getFacts(), effects = effectsOf(getNumbers());
  const loaded: Loaded = library && { corpus: buildCorpus(library.library, getExplainerCaptions(), getPlain(), library.stage === "reviewed" ? getWithdrawn()?.passages : [], effects), facts: facts && withFigures(facts, effects), stage: library.stage };
  kept = { stamp, loaded };
  return loaded;
}

const send = (body: unknown, status = 200) => Response.json(body, { status, headers: PRIVATE });
/** Says what went wrong in general. Never repeats what was sent. */
const refuse = (error: string, status: number) => send({ error }, status);

/** Tells the page which modes exist. No keys, model names or settings. */
export async function GET() {
  await connection();
  const loaded = getLibrary();
  const status: AskStatus = { stage: loaded?.stage ?? null, groq: loaded !== null && groqSettings() !== null, voice: voiceSettings().mode, emergency: loaded ? getSharedGuidance(loaded.library, "emergency") : null };
  return send(status);
}

export async function POST(request: Request) {
  if (request.headers.get("sec-fetch-site") === "cross-site") return refuse("not-allowed", 403);
  const origin = request.headers.get("origin");
  if (origin && URL.parse(origin)?.host !== request.headers.get("host")) return refuse("not-allowed", 403);
  if (!request.headers.get("content-type")?.startsWith("application/json")) return refuse("not-json", 415);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_BYTES) return refuse("too-long", 413);
  const visitor = request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  if (!questions(visitor)) return refuse("too-many", 429);

  try {
    const text = await request.text();
    if (text.length > MAX_BYTES) return refuse("too-long", 413);
    let json: unknown = null;
    try {
      json = JSON.parse(text);
    } catch {}
    const parsed = askRequestSchema.safeParse(json);
    if (!parsed.success) return refuse("not-understood", 400);

    const loaded = load();
    const settings = parsed.data.mode === "groq" ? groqSettings() : null;
    const allowed = settings && outside(visitor);
    return send(await respond(parsed.data, loaded, allowed ? (turn) => writeWithGroq(turn, settings, request.signal) : null));
  } catch {
    // The error may hold the question, so it goes nowhere.
    return refuse("failed", 500);
  }
}
