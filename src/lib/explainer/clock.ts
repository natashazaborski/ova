import { DISSOLVE, REST } from "./steps";

type Environment = {
  now: () => number;
  request: (callback: () => void) => number;
  cancel: (id: number) => void;
};

const browser: Environment = {
  now: () => performance.now() / 1000,
  request: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
};

/** Only one figure may move at a time. Starting one stops the other. */
let running: ExplainerClock | null = null;
export const runningClock = () => running;
const watchers = new Set<() => void>();
/** Tells the page when any figure starts or stops. */
export const watchRunning = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
const nowRunning = (clock: ExplainerClock | null) => {
  running = clock;
  watchers.forEach((w) => w());
};
const take = (clock: ExplainerClock) => {
  if (running && running !== clock) running.pause();
  nowRunning(clock);
};

/**
 * One playhead. Everything in a figure is drawn from `time`, so seeking to a
 * moment always gives the same picture. It follows elapsed time, not frames.
 */
export class ExplainerClock {
  time = 0;
  playing = false;
  loop = false;
  /** The speed the reader chose. A recording plays at the same speed. */
  rate = 1;
  /** A recording's own position. While set, the picture follows the voice. */
  follow: (() => number | null) | null = null;
  /** Goes up on every deliberate move, so the voice knows to move too. */
  jumps = 0;
  /** Set when a step was picked while still: shown at `at`, played from `from`. */
  private parked: { at: number; from: number } | null = null;
  /** Set while one step plays alone. It stops there. */
  private until: number | null = null;
  private frame = 0;
  private last = 0;
  private listeners = new Set<() => void>();

  constructor(
    /** End of the story. The dissolve comes after this. */
    public duration: number,
    private env: Environment = browser,
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };
  private tell() {
    this.listeners.forEach((listener) => listener());
  }

  play = () => {
    this.until = null;
    if (this.playing) return;
    take(this);
    if (this.parked) this.time = this.parked.from;
    else if (this.time >= this.duration) this.time = 0;
    this.parked = null;
    this.jumps += 1;
    this.playing = true;
    this.last = this.env.now();
    this.frame = this.env.request(this.tick);
    this.tell();
  };

  /** Plays one step, then rests on its last frame. */
  playPart = (from: number, end: number) => {
    this.pause();
    this.seek(from);
    this.play();
    this.until = end;
  };

  pause = () => {
    this.until = null;
    if (!this.playing) return;
    this.playing = false;
    this.env.cancel(this.frame);
    if (running === this) nowRunning(null);
    // Never rest on a half-melted frame.
    this.time = Math.min(this.time, this.duration);
    this.tell();
  };

  toggle = () => (this.playing ? this.pause() : this.play());

  /** Shows a step at its clearest moment. Playing then starts that step. */
  park = (at: number, from: number) => {
    this.seek(at);
    this.parked = { at: this.time, from };
  };

  seek = (time: number) => {
    this.parked = null;
    this.jumps += 1;
    this.time = Math.min(this.duration, Math.max(0, Number.isFinite(time) ? time : 0));
    this.tell();
  };

  replay = () => {
    this.parked = null;
    this.jumps += 1;
    this.time = 0;
    this.last = this.env.now();
    if (this.playing) this.tell();
    else this.play();
  };

  setRate = (rate: number) => {
    this.rate = rate;
    this.tell();
  };

  setLoop = (loop: boolean) => {
    this.loop = loop;
    this.tell();
  };

  private tick = () => {
    if (!this.playing) return;
    const now = this.env.now();
    // A long gap means the page was busy, not that the story moved on.
    const heard = this.follow?.() ?? null;
    // Between two tellings the voice is silent, and the picture melts away and back by itself.
    if (this.loop && this.follow && this.until === null && Math.max(this.time, heard ?? 0) >= this.duration) {
      this.time = Math.max(this.time, this.duration) + Math.min(0.25, Math.max(0, now - this.last)) * this.rate;
      if (this.time >= this.duration + REST + DISSOLVE) {
        this.time = 0;
        // A jump, so the voice starts again too.
        this.jumps += 1;
      }
    } else if (heard !== null) this.time = Math.min(this.duration, heard);
    // Following a voice that is still loading: hold, and do not run ahead.
    else if (!this.follow) this.time += Math.min(0.25, Math.max(0, now - this.last)) * this.rate;
    this.last = now;
    if (this.until !== null && this.time >= this.until) {
      // Just inside the step, so it stays the current one.
      this.time = this.until - 0.01;
      this.pause();
      return;
    }
    if (!this.loop && this.time >= this.duration) {
      this.time = this.duration;
      this.pause();
      return;
    }
    this.time %= this.duration + REST + DISSOLVE;
    this.tell();
    this.frame = this.env.request(this.tick);
  };

  /**
   * How strongly the end and the start are drawn. One leaves before the other
   * arrives, so two pictures are never laid over each other.
   */
  static fade(time: number, duration: number): { end: number; start: number } {
    const k = Math.min(1, Math.max(0, (time - duration - REST) / DISSOLVE));
    return { end: Math.max(0, 1 - k * 2), start: Math.max(0, k * 2 - 1) };
  }
}
