import { connection } from "next/server";
import { buildCorpus } from "@/lib/ask/corpus";
import { groqSettings, planWithGroq } from "@/lib/ask/groq";
import { createLimiter } from "@/lib/ask/limit";
import { respond, type Loaded } from "@/lib/ask/respond";
import { askRequestSchema, type AskStatus } from "@/lib/ask/types";
import { getExplainerCaptions, getLibrary, getPlain } from "@/lib/content/library";
import { voiceSettings } from "@/lib/voice/transcribe";
import { getSharedGuidance } from "@/lib/content/selectors";

const MAX_BYTES = 4096;
const PRIVATE = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const questions = createLimiter(60, 60_000);
const outside = createLimiter(20, 60_000);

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

    const library = getLibrary();
    const loaded: Loaded = library && { corpus: buildCorpus(library.library, getExplainerCaptions(), getPlain()), stage: library.stage };
    const settings = parsed.data.mode === "groq" ? groqSettings() : null;
    const allowed = settings && outside(visitor);
    return send(await respond(parsed.data, loaded, allowed ? (turn, question) => planWithGroq(turn, question, settings, request.signal) : null));
  } catch {
    // The error may hold the question, so it goes nowhere.
    return refuse("failed", 500);
  }
}
