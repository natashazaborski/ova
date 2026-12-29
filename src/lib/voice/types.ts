/** Shared by the browser and the server. */
export type VoiceMode = "off" | "mock" | "groq";
export const MAX_SECONDS = 30;
/** Thirty seconds of speech at 32 kbit/s is about 120 kB. */
export const AUDIO_BITS = 32_000;
export const MAX_AUDIO_BYTES = 1_000_000;

export type TranscribeError = "voice-off" | "not-allowed" | "bad-audio" | "too-long" | "no-speech" | "busy" | "timeout" | "failed";
export type Transcript = { text: string; /** The service was not confident, so say so. */ unsure: boolean; /** Mock mode only. */ sample?: string };

/** Containers a browser can record that the speech service also accepts. */
export const CONTAINERS = { "audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav" } as const;
export type Container = keyof typeof CONTAINERS;
export const containerOf = (type: string): Container | null => {
  const base = type.split(";")[0].trim().toLowerCase();
  return Object.hasOwn(CONTAINERS, base) ? (base as Container) : null;
};
