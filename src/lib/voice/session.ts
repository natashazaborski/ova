import { AUDIO_BITS, containerOf, CONTAINERS, MAX_SECONDS, type TranscribeError, type Transcript } from "./types";

export type VoiceError = TranscribeError | "denied" | "no-device" | "device-busy" | "no-answer" | "unsupported" | "recorder" | "offline";
export type VoiceState =
  | { step: "idle" }
  /** Before the first recording: what will happen to it. */
  | { step: "intro" }
  | { step: "asking" }
  | { step: "recording"; seconds: number; /** Real loudness, 0 to 1. Null when it cannot be measured. */ level: number | null }
  /** Stopped on this device and not sent. */
  | { step: "held"; reason: "limit" | "quiet" }
  | { step: "sending" }
  | { step: "error"; code: VoiceError };

/** The browser parts, passed in so tests and mock mode need no microphone. */
export type VoiceEnvironment = {
  supported: () => boolean;
  open: () => Promise<MediaStream>;
  record: (stream: MediaStream) => MediaRecorder;
  /** Reads loudness, or null when it cannot. */
  listen: (stream: MediaStream) => { level: () => number; close: () => void } | null;
  send: (form: FormData, signal: AbortSignal) => Promise<Response>;
  now: () => number;
};

const TYPES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
const ANSWER_MS = 30_000;
const SEND_MS = 16_000;
/** Below this, a room is just a room. */
const QUIET = 0.008;

export const browserVoice: VoiceEnvironment = {
  supported: () => typeof window !== "undefined" && window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== "undefined" && TYPES.some((t) => MediaRecorder.isTypeSupported(t)),
  open: () => navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } }),
  record: (stream) => new MediaRecorder(stream, { mimeType: TYPES.find((t) => MediaRecorder.isTypeSupported(t)), audioBitsPerSecond: AUDIO_BITS }),
  listen: (stream) => {
    try {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      return {
        level: () => {
          analyser.getFloatTimeDomainData(samples);
          return Math.sqrt(samples.reduce((sum, v) => sum + v * v, 0) / samples.length);
        },
        close: () => void context.close().catch(() => {}),
      };
    } catch {
      return null;
    }
  },
  send: (body, signal) => fetch("/api/transcribe", { method: "POST", body, signal, cache: "no-store" }),
  now: () => performance.now(),
};

const problemOf = (error: unknown): VoiceError => {
  const name = (error as { name?: string } | null)?.name;
  if (name === "NotAllowedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "no-device";
  if (name === "NotReadableError" || name === "AbortError") return "device-busy";
  return "recorder";
};

/** People are told once per visit. Held in memory, so a reload asks again. */
let told = false;
export const forgetIntro = () => void (told = false);

/**
 * One recording at a time, from a tap to editable text. The microphone is
 * open only while the state says "recording". Every way out goes through
 * `reset`, which also makes anything still on its way too late to matter.
 */
export class VoiceSession {
  state: VoiceState = { step: "idle" };
  private turn = 0;
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private meter: ReturnType<VoiceEnvironment["listen"]> = null;
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private ticker: ReturnType<typeof setInterval> | null = null;
  private abort: AbortController | null = null;
  private clip: Blob | null = null;
  private heard = false;
  private listeners = new Set<() => void>();

  constructor(
    private env: VoiceEnvironment,
    private onTranscript: (transcript: Transcript) => void = () => {},
  ) {}
  /** Says who gets the words. */
  handTo = (onTranscript: (transcript: Transcript) => void) => void (this.onTranscript = onTranscript);

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private set(state: VoiceState) {
    this.state = state;
    this.listeners.forEach((l) => l());
  }

  /** Closes the microphone and stops every timer. Keeps a finished clip. */
  private release() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.meter?.close();
    this.meter = null;
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    this.timers.forEach(clearTimeout);
    this.timers.clear();
  }
  private reset() {
    this.turn += 1;
    this.abort?.abort();
    this.abort = null;
    const { recorder } = this;
    this.recorder = null;
    if (recorder) {
      recorder.ondataavailable = recorder.onstop = recorder.onerror = null;
      if (recorder.state !== "inactive") recorder.stop();
    }
    this.release();
    this.clip = null;
    return this.turn;
  }
  private fail(code: VoiceError) {
    this.reset();
    this.set({ step: "error", code });
  }
  private after(ms: number, turn: number, run: () => void) {
    this.timers.add(setTimeout(() => turn === this.turn && run(), ms));
  }

  /** The microphone button. Explains first, the first time. */
  begin = () => {
    if (!this.env.supported()) return this.fail("unsupported");
    if (told) return void this.start();
    this.reset();
    this.set({ step: "intro" });
  };
  accept = () => {
    told = true;
    void this.start();
  };

  private async start() {
    const turn = this.reset();
    this.heard = false;
    this.set({ step: "asking" });
    this.after(ANSWER_MS, turn, () => this.fail("no-answer"));
    let stream: MediaStream;
    try {
      stream = await this.env.open();
    } catch (error) {
      if (turn === this.turn) this.fail(problemOf(error));
      return;
    }
    // Allowed too late: they have moved on, so close it straight away.
    if (turn !== this.turn) return stream.getTracks().forEach((t) => t.stop());
    this.timers.forEach(clearTimeout);
    this.stream = stream;
    try {
      this.capture(stream, turn);
    } catch (error) {
      this.fail(problemOf(error));
    }
  }

  private capture(stream: MediaStream, turn: number) {
    const recorder = this.env.record(stream);
    const chunks: Blob[] = [];
    this.recorder = recorder;
    this.meter = this.env.listen(stream);
    recorder.ondataavailable = (e) => void (e.data.size > 0 && chunks.push(e.data));
    recorder.onerror = () => turn === this.turn && this.fail("recorder");
    // The last piece of sound arrives just before this event.
    recorder.onstop = () => {
      if (turn !== this.turn) return;
      this.release();
      this.recorder = null;
      this.clip = new Blob(chunks, { type: recorder.mimeType });
      if (this.clip.size === 0) return this.fail("no-speech");
      if (this.wants === "send" && this.heard) void this.send();
      else this.set({ step: "held", reason: this.wants === "send" ? "quiet" : "limit" });
    };
    // A device unplugged half way ends the clip rather than the question.
    stream.getTracks().forEach((t) => t.addEventListener?.("ended", () => turn === this.turn && this.stop("limit")));
    recorder.start();
    const from = this.env.now();
    if (!this.meter) this.heard = true;
    this.set({ step: "recording", seconds: 0, level: this.meter ? 0 : null });
    this.ticker = setInterval(() => {
      const seconds = (this.env.now() - from) / 1000;
      const loud = this.meter?.level() ?? null;
      if (loud !== null && loud > QUIET) this.heard = true;
      if (seconds >= MAX_SECONDS) return this.stop("limit");
      this.set({ step: "recording", seconds: Math.floor(seconds), level: loud === null ? null : Math.min(1, loud * 9) });
    }, 100);
  }

  private wants: "send" | "limit" = "send";
  private stop(wants: "send" | "limit") {
    this.wants = wants;
    if (this.ticker) clearInterval(this.ticker);
    this.ticker = null;
    if (this.recorder?.state === "recording") this.recorder.stop();
  }
  /** "Stop and transcribe". A clip with no sound in it waits instead. */
  finish = () => this.stop("send");
  /** Sends a held clip. The only other way a clip leaves this device. */
  sendHeld = () => void (this.state.step === "held" && this.send());
  /** Before sending, nothing leaves. After, the reply is ignored. */
  discard = () => {
    this.reset();
    this.set({ step: "idle" });
  };
  /** Another tab or app came forward. Unsent sound is thrown away. */
  hide = () => {
    if (["asking", "recording", "held"].includes(this.state.step)) this.discard();
  };

  private async send() {
    const { clip, turn } = this;
    const container = clip && containerOf(clip.type);
    if (!clip || !container) return this.fail("bad-audio");
    this.set({ step: "sending" });
    this.clip = null;
    const abort = new AbortController();
    this.abort = abort;
    this.after(SEND_MS, turn, () => this.fail("timeout"));
    const form = new FormData();
    form.set("audio", new File([clip], `question.${CONTAINERS[container]}`, { type: container }));
    try {
      const response = await this.env.send(form, abort.signal);
      const body = (await response.json().catch(() => null)) as (Transcript & { error?: TranscribeError }) | null;
      if (turn !== this.turn) return;
      if (!response.ok || !body?.text) return this.fail(body?.error ?? "failed");
      this.reset();
      this.set({ step: "idle" });
      this.onTranscript(body);
    } catch {
      if (turn === this.turn) this.fail("offline");
    }
  }
}

/** Mock mode: a short made-up tone, no microphone and no permission. */
export const mockVoice: VoiceEnvironment = {
  ...browserVoice,
  supported: () => true,
  open: async () => ({ getTracks: () => [] }) as unknown as MediaStream,
  listen: () => ({ level: () => 0.03 + 0.02 * Math.sin(performance.now() / 140), close: () => {} }),
  record: () => {
    const recorder = { state: "inactive", mimeType: "audio/wav", ondataavailable: null, onstop: null, onerror: null } as unknown as MediaRecorder & { state: string };
    recorder.start = () => void (recorder.state = "recording");
    recorder.stop = () => {
      recorder.state = "inactive";
      queueMicrotask(() => {
        recorder.ondataavailable?.({ data: tone() } as BlobEvent);
        recorder.onstop?.(new Event("stop"));
      });
    };
    return recorder;
  },
};
/** A valid quarter-second WAV file. */
export function tone(rate = 8000, seconds = 0.25): Blob {
  const samples = Math.round(rate * seconds), view = new DataView(new ArrayBuffer(44 + samples));
  const write = (at: number, text: string) => [...text].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
  write(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  write(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  write(36, "data");
  view.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) view.setUint8(44 + i, 128 + 40 * Math.sin((i / rate) * 2 * Math.PI * 330));
  return new Blob([view], { type: "audio/wav" });
}
