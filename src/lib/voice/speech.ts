/**
 * Reads words aloud with a voice that is already on this device. A voice that
 * needs the internet is never used, because it would send the text out.
 */
const rank = (v: SpeechSynthesisVoice) => (/^en[-_]CA/i.test(v.lang) ? 0 : v.default ? 1 : /^en[-_](US|GB)/i.test(v.lang) ? 2 : 3);
export const localVoices = (voices: SpeechSynthesisVoice[]) => voices.filter((v) => v.localService === true && /^en([-_]|$)/i.test(v.lang)).sort((a, b) => rank(a) - rank(b));
export const pickVoice = (voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null => localVoices(voices)[0] ?? null;

/** "VERY COMMON:" would be spelled out letter by letter. Words are unchanged. */
export const speakable = (text: string) => text.replace(/\b(?:VERY |UN)?(?:COMMON|RARE)\b/g, (m) => m[0] + m.slice(1).toLowerCase()).replace(/\s+/g, " ").trim();

const RATE = 0.96;
/** Roughly how long a sentence takes to say, in seconds. */
export const secondsToSay = (text: string) => speakable(text).split(" ").length / (2.7 * RATE) + 0.4;

/** A voice that has not begun by now is not going to. */
const STALLED = 3500;

export class Reader {
  speaking = false;
  /** Every voice on this device was tried, and none made a sound. */
  failed = false;
  voice: SpeechSynthesisVoice | null = null;
  private turn = 0;
  private watchdog: ReturnType<typeof setTimeout> | undefined;
  /** Kept here because some browsers forget a sentence nobody holds on to. */
  private queue: SpeechSynthesisUtterance[] = [];
  private done: (() => void) | undefined;
  private listeners = new Set<() => void>();
  constructor(private synth: SpeechSynthesis | null = typeof window === "undefined" ? null : (window.speechSynthesis ?? null)) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    // Some browsers list their voices only after a moment.
    const load = () => this.load();
    this.synth?.addEventListener?.("voiceschanged", load);
    load();
    return () => {
      this.listeners.delete(listener);
      this.synth?.removeEventListener?.("voiceschanged", load);
    };
  };
  private tell = () => this.listeners.forEach((l) => l());
  private load() {
    const voice = this.synth ? pickVoice(this.synth.getVoices()) : null;
    if (voice?.voiceURI === this.voice?.voiceURI) return;
    this.voice = voice;
    this.tell();
  }

  /** `done` runs once: at the last word, when something else cuts in, or if no voice will speak. */
  read = (parts: string[], done?: () => void) => {
    this.stop();
    if (!this.synth || !this.voice) return done?.();
    // One sentence at a time: long passages are cut off in some browsers.
    const lines = parts.flatMap((p) => speakable(p).split(/(?<=[.!?]) (?=[A-Z])/)).filter(Boolean);
    if (lines.length === 0) return done?.();
    this.speaking = true;
    this.failed = false;
    this.done = done;
    this.tell();
    this.say(lines, [this.voice, ...localVoices(this.synth.getVoices()).filter((v) => v.voiceURI !== this.voice!.voiceURI)]);
  };

  private say(lines: string[], voices: SpeechSynthesisVoice[]) {
    const turn = ++this.turn, [voice, ...others] = voices, synth = this.synth!;
    const end = () => turn === this.turn && this.finish();
    /** Clears a stuck voice, then tries the next one on the device. */
    const next = () => {
      if (turn !== this.turn) return;
      // Cancelling reports an error for each sentence, so move on first.
      this.turn += 1;
      synth.cancel();
      if (others.length === 0) {
        this.failed = true;
        return this.finish();
      }
      this.voice = others[0];
      this.say(lines, others);
    };
    let begun = false;
    this.queue = lines.map((line, i) => {
      const words = new SpeechSynthesisUtterance(line);
      words.voice = voice;
      words.lang = voice.lang;
      words.rate = RATE;
      words.onstart = () => {
        if (turn !== this.turn) return;
        begun = true;
        clearTimeout(this.watchdog);
      };
      if (i === lines.length - 1) words.onend = end;
      words.onerror = () => (begun ? end() : next());
      return words;
    });
    clearTimeout(this.watchdog);
    this.watchdog = setTimeout(next, STALLED);
    // Speech left paused by an earlier page stays silent until it is resumed.
    synth.resume?.();
    this.queue.forEach((words) => synth.speak(words));
  }

  private finish() {
    const { done } = this;
    this.turn += 1;
    clearTimeout(this.watchdog);
    this.queue = [];
    this.done = undefined;
    this.speaking = false;
    this.tell();
    done?.();
  }

  stop = () => {
    if (!this.speaking) return;
    this.turn += 1;
    this.synth?.cancel();
    this.finish();
  };
}

let shared: Reader | null = null;
/** One voice for the whole page, so an answer and an animation never overlap. */
export const pageReader = () => (shared ??= new Reader());
