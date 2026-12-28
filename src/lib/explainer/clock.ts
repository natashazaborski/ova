/** Time the last frame takes to melt back into the first. */
export const DISSOLVE = 0.8;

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
const take = (clock: ExplainerClock) => {
  if (running && running !== clock) running.pause();
  running = clock;
};

/**
 * One playhead. Everything in a figure is drawn from `time`, so seeking to a
 * moment always gives the same picture. It follows elapsed time, not frames.
 */
export class ExplainerClock {
  time = 0;
  playing = false;
  loop = true;
  /** Set when a step was picked while still: shown at `at`, played from `from`. */
  private parked: { at: number; from: number } | null = null;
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
    if (this.playing) return;
    take(this);
    if (this.parked) this.time = this.parked.from;
    else if (this.time >= this.duration) this.time = 0;
    this.parked = null;
    this.playing = true;
    this.last = this.env.now();
    this.frame = this.env.request(this.tick);
    this.tell();
  };

  pause = () => {
    if (!this.playing) return;
    this.playing = false;
    this.env.cancel(this.frame);
    if (running === this) running = null;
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
    this.time = Math.min(this.duration, Math.max(0, Number.isFinite(time) ? time : 0));
    this.tell();
  };

  replay = () => {
    this.parked = null;
    this.time = 0;
    this.last = this.env.now();
    if (this.playing) this.tell();
    else this.play();
  };

  setLoop = (loop: boolean) => {
    this.loop = loop;
    this.tell();
  };

  private tick = () => {
    if (!this.playing) return;
    const now = this.env.now();
    // A long gap means the page was busy, not that the story moved on.
    this.time += Math.min(0.25, Math.max(0, now - this.last));
    this.last = now;
    if (!this.loop && this.time >= this.duration) {
      this.time = this.duration;
      this.pause();
      return;
    }
    this.time %= this.duration + DISSOLVE;
    this.tell();
    this.frame = this.env.request(this.tick);
  };

  /** Where the end is melting into the start, from 0 to 1. */
  static melt(time: number, duration: number) {
    return Math.min(1, Math.max(0, (time - duration) / DISSOLVE));
  }
}
