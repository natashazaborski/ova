import { createLimiter } from "@/lib/ask/limit";
import { readClip, VoiceProblem } from "@/lib/voice/audio";
import { mockTranscript, transcribeWithGroq, voiceSettings } from "@/lib/voice/transcribe";
import type { TranscribeError } from "@/lib/voice/types";

const clips = createLimiter(10, 60_000);
const STATUS: Record<TranscribeError, number> = { "voice-off": 404, "not-allowed": 403, "bad-audio": 415, "too-long": 413, "no-speech": 422, busy: 429, timeout: 504, failed: 502 };
const send = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
const refuse = (error: TranscribeError) => send({ error }, STATUS[error]);

/** One clip in, its words out. Nothing is written down on the way through. */
export async function POST(request: Request) {
  const settings = voiceSettings();
  if (settings.mode === "off") return refuse("voice-off");
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site" || (origin && URL.parse(origin)?.host !== request.headers.get("host"))) return refuse("not-allowed");
  if (!clips(request.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local")) return refuse("busy");
  try {
    const clip = await readClip(request);
    return send(settings.mode === "mock" ? mockTranscript() : await transcribeWithGroq(clip, settings, request.signal));
  } catch (error) {
    // The clip and any provider message stay out of the reply and the logs.
    return refuse(error instanceof VoiceProblem ? error.code : "failed");
  }
}
