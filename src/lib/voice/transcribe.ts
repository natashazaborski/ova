import "server-only";
import Groq, { toFile } from "groq-sdk";
import { MAX_QUESTION } from "../ask/types";
import { VoiceProblem, type Clip } from "./audio";
import type { Transcript, VoiceMode } from "./types";

const MODELS = new Set(["whisper-large-v3-turbo", "whisper-large-v3"]);
const DEFAULT_MODEL = "whisper-large-v3-turbo";
export const TRANSCRIBE_TIMEOUT_MS = 12_000;

export type VoiceSettings = { mode: "off" } | { mode: "mock" } | { mode: "groq"; apiKey: string; model: string };

/**
 * Off unless this server says otherwise, and always off in production. Text
 * answers through Groq never switch voice on. Nothing a browser sends can.
 */
export function voiceSettings(env: NodeJS.ProcessEnv = process.env): VoiceSettings {
  if (env.NODE_ENV === "production") return { mode: "off" };
  const wanted = env.OVA_VOICE_MODE?.trim() as VoiceMode | undefined;
  if (wanted === "mock") return { mode: "mock" };
  const apiKey = env.GROQ_API_KEY?.trim();
  const model = env.GROQ_STT_MODEL?.trim() || DEFAULT_MODEL;
  return wanted === "groq" && apiKey && MODELS.has(model) ? { mode: "groq", apiKey, model } : { mode: "off" };
}

/** The same fixed list for everyone, so it reveals nothing about a visitor. */
const SPELLING = "Birth control, IUD, copper IUD, hormonal IUD, patch, vaginal ring, implant, norethindrone, drospirenone, levonorgestrel, ulipristal, progestin, ovulation, cervical mucus, uterine lining.";

type Segment = { avg_logprob?: number; no_speech_prob?: number };
const average = (numbers: number[]) => (numbers.length ? numbers.reduce((a, b) => a + b, 0) / numbers.length : null);

/** Text exactly as heard. It is never corrected here, only trimmed. */
export function readTranscript(raw: { text?: unknown; segments?: unknown }): Transcript {
  const text = typeof raw.text === "string" ? raw.text.replace(/\s+/g, " ").trim() : "";
  const segments = (Array.isArray(raw.segments) ? raw.segments : []) as Segment[];
  const silence = average(segments.flatMap((s) => s.no_speech_prob ?? []));
  const confidence = average(segments.flatMap((s) => s.avg_logprob ?? []));
  // On a silent clip the service can repeat its spelling list back.
  const echo = text.length > 24 && SPELLING.toLowerCase().includes(text.toLowerCase().replace(/\.$/, ""));
  if (!/\p{L}/u.test(text) || echo || (silence !== null && silence > 0.6)) throw new VoiceProblem("no-speech");
  return { text: text.slice(0, MAX_QUESTION), unsure: text.length > MAX_QUESTION || (confidence !== null && confidence < -0.6) || (silence !== null && silence > 0.35) };
}

export async function transcribeWithGroq(clip: Clip, settings: { apiKey: string; model: string }, signal?: AbortSignal, fetcher?: typeof fetch): Promise<Transcript> {
  const client = new Groq({ apiKey: settings.apiKey, timeout: TRANSCRIBE_TIMEOUT_MS, maxRetries: 0, logLevel: "off", ...(fetcher ? { fetch: fetcher } : {}) });
  let raw: unknown;
  try {
    raw = await client.audio.transcriptions.create(
      { file: await toFile(clip.bytes, clip.name, { type: clip.type }), model: settings.model, language: "en", response_format: "verbose_json", temperature: 0, prompt: SPELLING },
      { signal },
    );
  } catch (error) {
    // Only the kind of trouble goes on. The message could hold anything.
    if (error instanceof Groq.APIConnectionTimeoutError) throw new VoiceProblem("timeout");
    const status = error instanceof Groq.APIError ? error.status : undefined;
    throw new VoiceProblem(status === 429 ? "busy" : status === 400 || status === 413 || status === 415 ? "bad-audio" : "failed");
  }
  return readTranscript(raw as { text?: unknown });
}

/** Made-up phrases that walk through the demonstration, in order. */
export const SAMPLES = ["Show me how the patch gets into my body.", "What about the ring?", "Where’s the copper?", "Zoom in on that.", "Undo."];
let next = 0;
export const mockTranscript = (): Transcript => {
  const at = next++ % SAMPLES.length;
  return { text: SAMPLES[at], unsure: false, sample: `Sample ${at + 1} of ${SAMPLES.length}` };
};
