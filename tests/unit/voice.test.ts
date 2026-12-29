import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/transcribe/route";
import { readClip, sniff } from "@/lib/voice/audio";
import { browserVoice, forgetIntro, mockVoice, tone, VoiceSession, type VoiceEnvironment } from "@/lib/voice/session";
import { pickVoice, Reader, speakable } from "@/lib/voice/speech";
import { readTranscript, SAMPLES, transcribeWithGroq, voiceSettings } from "@/lib/voice/transcribe";
import type { Transcript } from "@/lib/voice/types";

const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, ...new Array(600).fill(7)]);
const form = (parts: [string, Blob | string, string?][]) => {
  const f = new FormData();
  for (const [name, value, file] of parts) if (typeof value === "string") f.append(name, value); else f.append(name, value, file ?? "question.webm");
  return f;
};
const request = (body: BodyInit, headers: Record<string, string> = {}) => new Request("http://localhost:3000/api/transcribe", { method: "POST", body, headers: { host: "localhost:3000", ...headers } });
/** The body as bytes, the way a server receives it. */
const sealed = async (body: BodyInit) => {
  const whole = new Response(body);
  return request(await whole.arrayBuffer(), { "content-type": whole.headers.get("content-type") ?? "text/plain" });
};
const clip = (bytes: Uint8Array<ArrayBuffer> = WEBM, type = "audio/webm") => new Blob([bytes], { type });

describe("one clip, checked by its bytes", () => {
  it("accepts a real recording", async () => {
    expect(await readClip(request(form([["audio", clip()]])))).toMatchObject({ type: "audio/webm", name: "question.webm" });
    expect(sniff(new Uint8Array(await tone().arrayBuffer()))).toBe("audio/wav");
  });
  it.each<[string, () => BodyInit, string]>([
    ["renamed file", () => form([["audio", clip(WEBM, "audio/mp4")]]), "bad-audio"],
    ["not audio", () => form([["audio", clip(new Uint8Array(600).fill(65))]]), "bad-audio"],
    ["two files", () => form([["audio", clip()], ["audio", clip()]]), "bad-audio"],
    ["a model option", () => form([["audio", clip()], ["model", "other"]]), "bad-audio"],
    ["a link instead", () => form([["url", "https://example.com/a.webm"]]), "bad-audio"],
    ["too big", () => form([["audio", clip(new Uint8Array(1_100_000).fill(1))]]), "too-long"],
    ["almost empty", () => form([["audio", clip(WEBM.slice(0, 40))]]), "no-speech"],
    ["not a form", () => "hello", "bad-audio"],
  ])("refuses: %s", async (_, body, code) => {
    await expect(readClip(await sealed(body()))).rejects.toMatchObject({ code });
  });
  it("stops reading once past the limit, whatever the headers say", async () => {
    let pulled = 0;
    const endless = new ReadableStream({ pull: (c) => (pulled++, c.enqueue(new Uint8Array(100_000))) });
    const r = new Request("http://localhost:3000/api/transcribe", { method: "POST", body: endless, headers: { "content-type": "multipart/form-data; boundary=x" }, duplex: "half" } as RequestInit);
    await expect(readClip(r)).rejects.toMatchObject({ code: "too-long" });
    expect(pulled).toBeLessThan(20);
  });
});

describe("the route", () => {
  afterEach(() => vi.unstubAllEnvs());
  it("is closed by default, in production, and whatever the browser asks", async () => {
    for (const env of [{}, { OVA_ASK_MODE: "groq", GROQ_API_KEY: "k" }, { NODE_ENV: "production", OVA_VOICE_MODE: "groq", GROQ_API_KEY: "k" }, { NODE_ENV: "production", OVA_VOICE_MODE: "mock" }] as Record<string, string>[]) expect(voiceSettings({ NODE_ENV: "development", ...env } as NodeJS.ProcessEnv).mode).toBe("off");
    vi.stubEnv("OVA_VOICE_MODE", "off");
    const response = await POST(new Request("http://localhost:3000/api/transcribe?mode=mock", { method: "POST", body: form([["audio", clip()]]) }));
    expect(response.status).toBe(404);
  });
  it("mock mode answers from samples and calls nobody", async () => {
    vi.stubEnv("OVA_VOICE_MODE", "mock");
    const outside = vi.spyOn(globalThis, "fetch");
    const response = await POST(request(form([["audio", tone(), "question.wav"]])));
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(SAMPLES).toContain(((await response.json()) as Transcript).text);
    expect((await POST(request(form([["audio", clip()]]), { origin: "https://elsewhere.example" }))).status).toBe(403);
    expect(outside).not.toHaveBeenCalled();
    outside.mockRestore();
  });
});

describe("Groq speech, with a fake provider", () => {
  const settings = { apiKey: "test-key-not-real", model: "whisper-large-v3-turbo" };
  const heard = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status })) as unknown as typeof fetch;
  /** The SDK first checks that fetch can send forms, using an empty data: link. */
  const calls = (fetcher: typeof fetch) => vi.mocked(fetcher).mock.calls.filter(([url]) => !String(url).startsWith("data:"));
  const run = (fetcher: typeof fetch) => transcribeWithGroq({ bytes: WEBM, type: "audio/webm", name: "question.webm" }, settings, undefined, fetcher);
  it("sends the clip, the language and a fixed spelling list, and no context", async () => {
    const fetcher = heard({ text: " Does it not hurt? ", segments: [{ avg_logprob: -0.2, no_speech_prob: 0.01 }] });
    expect(await run(fetcher)).toEqual({ text: "Does it not hurt?", unsure: false });
    const [url, init] = calls(fetcher)[0];
    expect(String(url)).toMatch(/audio\/transcriptions$/);
    const keys = [...(init!.body as FormData).keys()].sort();
    expect(keys).toEqual(["file", "language", "model", "prompt", "response_format", "temperature"]);
  });
  it.each<[string, typeof fetch, string]>([
    ["silence", heard({ text: "Thank you.", segments: [{ no_speech_prob: 0.9 }] }), "no-speech"],
    ["nothing", heard({ text: "  ", segments: [] }), "no-speech"],
    ["its own spelling list", heard({ text: "patch, vaginal ring, implant, norethindrone", segments: [{ no_speech_prob: 0.2 }] }), "no-speech"],
    ["429", heard({ error: { message: "slow down" } }, 429), "busy"],
    ["400", heard({ error: { message: "bad file" } }, 400), "bad-audio"],
    ["500", heard({ error: { message: "secret detail" } }, 500), "failed"],
    ["offline", vi.fn(async () => { throw new Error("down"); }) as unknown as typeof fetch, "failed"],
  ])("%s becomes a plain code, once", async (_, fetcher, code) => {
    await expect(run(fetcher)).rejects.toMatchObject({ code, message: code });
    expect(calls(fetcher)).toHaveLength(1);
  });
  it("marks a shaky transcript instead of fixing it", () => {
    expect(readTranscript({ text: "The patch does not work 7 days", segments: [{ avg_logprob: -1.1 }] })).toEqual({ text: "The patch does not work 7 days", unsure: true });
  });
});

/** A stand-in browser whose microphone can be watched. */
function bench(over: Partial<VoiceEnvironment> = {}) {
  const tracks: { stop: ReturnType<typeof vi.fn>; live: boolean }[] = [];
  const meters = { open: 0 };
  let time = 0, level = 0.1;
  const env: VoiceEnvironment = {
    supported: () => true,
    open: vi.fn(async () => {
      const track = { live: true, stop: vi.fn(() => void (track.live = false)) };
      tracks.push(track);
      return { getTracks: () => [track] } as unknown as MediaStream;
    }),
    record: () => {
      const r = mockVoice.record({} as MediaStream);
      return r;
    },
    listen: () => (meters.open++, { level: () => level, close: () => void meters.open-- }),
    send: vi.fn(async () => Response.json({ text: "How does it work?", unsure: false })),
    now: () => time,
    ...over,
  };
  const words: Transcript[] = [];
  const session = new VoiceSession(env, (t) => words.push(t));
  const flush = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); await vi.advanceTimersByTimeAsync(0); };
  return { env, session, words, tracks, meters, flush, quiet: () => void (level = 0), pass: async (s: number) => { for (let i = 0; i < s * 10; i++) { time += 100; await vi.advanceTimersByTimeAsync(100); } } };
}

describe("the recorder", () => {
  beforeEach(() => { vi.useFakeTimers(); forgetIntro(); });
  afterEach(() => vi.useRealTimers());
  const start = async (b: ReturnType<typeof bench>) => { b.session.begin(); if (b.session.state.step === "intro") b.session.accept(); await b.flush(); };

  it("explains before the first recording only", async () => {
    const b = bench();
    b.session.begin();
    expect(b.session.state.step).toBe("intro");
    expect(b.env.open).not.toHaveBeenCalled();
    b.session.accept();
    await b.flush();
    expect(b.session.state.step).toBe("recording");
    b.session.discard();
    await start(b);
    expect(b.session.state.step).toBe("recording");
    b.session.discard();
  });

  it("goes from speech to text and lets go of the microphone first", async () => {
    const b = bench();
    await start(b);
    await b.pass(2);
    expect(b.session.state).toMatchObject({ step: "recording", seconds: 2 });
    b.session.finish();
    await b.flush();
    expect(b.tracks[0].live).toBe(false);
    expect(b.words).toEqual([{ text: "How does it work?", unsure: false }]);
    expect(b.session.state.step).toBe("idle");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("sends nothing when discarded, hidden or at the limit", async () => {
    const b = bench();
    await start(b);
    await b.pass(1);
    b.session.discard();
    await start(b);
    await b.pass(1);
    b.session.hide();
    expect(b.session.state.step).toBe("idle");
    await start(b);
    await b.pass(31);
    expect(b.session.state).toEqual({ step: "held", reason: "limit" });
    expect(b.tracks.every((t) => !t.live)).toBe(true);
    expect(b.env.send).not.toHaveBeenCalled();
    b.session.sendHeld();
    await b.flush();
    expect(b.env.send).toHaveBeenCalledTimes(1);
  });

  it("holds a silent clip back", async () => {
    const b = bench();
    b.quiet();
    await start(b);
    await b.pass(2);
    b.session.finish();
    await b.flush();
    expect(b.session.state).toEqual({ step: "held", reason: "quiet" });
    expect(b.env.send).not.toHaveBeenCalled();
  });

  it("closes a microphone that is allowed too late", async () => {
    let allow!: (s: MediaStream) => void;
    const stop = vi.fn();
    const b = bench({ open: () => new Promise((r) => (allow = r)) });
    await start(b);
    expect(b.session.state.step).toBe("asking");
    b.session.discard();
    allow({ getTracks: () => [{ stop }] } as unknown as MediaStream);
    await b.flush();
    expect(stop).toHaveBeenCalled();
    expect(b.session.state.step).toBe("idle");
    await start(b);
    await b.pass(31);
    expect(b.session.state).toEqual({ step: "error", code: "no-answer" });
  });

  it.each([["NotAllowedError", "denied"], ["NotFoundError", "no-device"], ["NotReadableError", "device-busy"]])("explains %s", async (name, code) => {
    const b = bench({ open: () => Promise.reject(Object.assign(new Error(), { name })) });
    await start(b);
    expect(b.session.state).toEqual({ step: "error", code });
  });
  it("handles unsupported browsers and recorder failures", async () => {
    const none = bench({ supported: () => false });
    none.session.begin();
    expect(none.session.state).toEqual({ step: "error", code: "unsupported" });
    const bad = bench({ record: () => { throw new Error("no codec"); } });
    await start(bad);
    expect(bad.session.state).toEqual({ step: "error", code: "recorder" });
    expect(bad.tracks[0].live).toBe(false);
  });

  it("ignores a transcript that arrives after cancelling", async () => {
    let reply!: (r: Response) => void;
    const b = bench({ send: vi.fn(() => new Promise<Response>((r) => (reply = r))) });
    await start(b);
    await b.pass(1);
    b.session.finish();
    await b.flush();
    expect(b.session.state.step).toBe("sending");
    const signal = vi.mocked(b.env.send).mock.calls[0][1];
    b.session.discard();
    expect(signal.aborted).toBe(true);
    reply(Response.json({ text: "Too late" }));
    await b.flush();
    expect(b.words).toEqual([]);
  });

  it.each([[429, "busy"], [422, "no-speech"], [504, "timeout"]])("reports %i and never resends by itself", async (status, code) => {
    const b = bench({ send: vi.fn(async () => Response.json({ error: code }, { status })) });
    await start(b);
    await b.pass(1);
    b.session.finish();
    await b.flush();
    expect(b.session.state).toEqual({ step: "error", code });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(b.env.send).toHaveBeenCalledTimes(1);
  });

  it("leaves nothing behind after ten rounds", async () => {
    const b = bench();
    for (let i = 0; i < 10; i++) {
      await start(b);
      await b.pass(1);
      if (i % 2) b.session.discard();
      else { b.session.finish(); await b.flush(); }
    }
    expect(b.tracks).toHaveLength(10);
    expect(b.tracks.every((t) => !t.live)).toBe(true);
    expect(b.meters.open).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(b.words).toHaveLength(5);
  });
  it("is unsupported here, where there is no browser", () => expect(browserVoice.supported()).toBe(false));
});

describe("reading aloud", () => {
  const voice = (over: Partial<SpeechSynthesisVoice>) => ({ lang: "en-US", localService: true, default: false, voiceURI: "a", name: "a", ...over }) as SpeechSynthesisVoice;
  it("uses only a voice on this device", () => {
    expect(pickVoice([voice({ localService: false }), voice({ lang: "fr-CA" })])).toBeNull();
    expect(pickVoice([voice({}), voice({ lang: "en-CA", voiceURI: "ca" })])?.voiceURI).toBe("ca");
  });
  it("keeps every word", () => {
    expect(speakable("VERY COMMON: heavier periods. LH rises.")).toBe("Very common: heavier periods. LH rises.");
  });
  it("waits for late voices, stops, and ignores an old ending", () => {
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
    const spoken: { text: string; onend?: () => void }[] = [];
    let voices: SpeechSynthesisVoice[] = [], late = () => {};
    const synth = { getVoices: () => voices, addEventListener: (_: string, f: () => void) => (late = f), removeEventListener: () => {}, speak: (u: { text: string }) => spoken.push(u), cancel: vi.fn() };
    const reader = new Reader(synth as unknown as SpeechSynthesis);
    reader.subscribe(() => {});
    reader.read(["Hello."]);
    expect(spoken).toHaveLength(0);
    voices = [voice({})];
    late();
    reader.read(["One sentence. Another one.", "Draft."]);
    expect(spoken.map((s) => s.text)).toEqual(["One sentence.", "Another one.", "Draft."]);
    reader.stop();
    expect(synth.cancel).toHaveBeenCalled();
    reader.read(["New answer."]);
    spoken[2].onend?.();
    expect(reader.speaking).toBe(true);
    spoken[3].onend?.();
    expect(reader.speaking).toBe(false);
    vi.unstubAllGlobals();
  });

  describe("when a voice is stuck", () => {
    type Line = { text: string; voice: SpeechSynthesisVoice; onstart?: () => void; onend?: () => void; onerror?: () => void };
    const setup = (count: number) => {
      vi.useFakeTimers();
      vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) {} });
      const spoken: Line[] = [], resume = vi.fn();
      const voices = Array.from({ length: count }, (_, i) => voice({ voiceURI: `v${i}` }));
      // Like a real browser, cancelling reports an error for what was waiting.
      const synth = { getVoices: () => voices, addEventListener: () => {}, removeEventListener: () => {}, resume, speak: (u: Line) => spoken.push(u), cancel: () => spoken.forEach((u) => u.onerror?.()) };
      const reader = new Reader(synth as unknown as SpeechSynthesis);
      reader.subscribe(() => {});
      return { reader, spoken, resume };
    };
    afterEach(() => (vi.useRealTimers(), vi.unstubAllGlobals()));

    it("wakes it, then tries the next one on the device", () => {
      const { reader, spoken, resume } = setup(2), done = vi.fn();
      reader.read(["Hello."], done);
      expect(resume).toHaveBeenCalled();
      vi.advanceTimersByTime(4000);
      expect(spoken.map((s) => s.voice.voiceURI)).toEqual(["v0", "v1"]);
      spoken[1].onstart?.();
      vi.advanceTimersByTime(20_000);
      expect([reader.speaking, reader.failed]).toEqual([true, false]);
      spoken[1].onend?.();
      expect(done).toHaveBeenCalledTimes(1);
      expect(reader.speaking).toBe(false);
    });
    it("says so when none will speak, and lets the picture go on", () => {
      const { reader } = setup(2), done = vi.fn();
      reader.read(["Hello."], done);
      vi.advanceTimersByTime(8000);
      expect([reader.speaking, reader.failed]).toEqual([false, true]);
      expect(done).toHaveBeenCalledTimes(1);
    });
    it("lets go of whoever was speaking when something else cuts in", () => {
      const { reader } = setup(1), first = vi.fn();
      reader.read(["Caption."], first);
      reader.read(["Answer."]);
      expect(first).toHaveBeenCalledTimes(1);
      expect(reader.speaking).toBe(true);
      reader.stop();
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});
