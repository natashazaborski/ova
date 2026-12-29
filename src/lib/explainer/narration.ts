import type { ExplainerClock } from "./clock";
import { isOpening, stepAt, type ExplainerStep } from "./steps";
import { secondsToSay } from "../voice/speech";

type Voice = { read: (parts: string[], done?: () => void) => void; stop: () => void };

/** Slower than this, the picture looks stuck rather than calm. */
const SLOWEST = 0.5;

/**
 * Says each step's caption while that step plays. The caption is read word for
 * word. If the voice needs longer than the picture, the picture slows down,
 * then waits, so the two never drift apart.
 */
export function narrate(clock: ExplainerClock, steps: ExplainerStep[], captions: string[], voice: Voice): () => void {
  let current = -1, last = 0, telling = 0;
  const release = () => {
    clock.rate = 1;
    clock.waitAt = null;
  };
  const quiet = () => {
    if (current === -1) return;
    current = -1;
    telling += 1;
    release();
    voice.stop();
  };
  const follow = () => {
    if (!clock.playing) return quiet();
    const { time } = clock, end = steps[steps.length - 1].end;
    if (time >= end && !isOpening(time, end)) return;
    const index = stepAt(steps, time), jumped = time < last - 0.3;
    last = time;
    if (index === current && !jumped) return;
    current = index;
    const step = steps[index], left = Math.max(0.1, step.end - time);
    clock.rate = Math.max(SLOWEST, Math.min(1, left / secondsToSay(captions[index])));
    clock.waitAt = step.end;
    const mine = ++telling;
    voice.read([captions[index]], () => mine === telling && release());
  };
  clock.once = true;
  const leave = clock.subscribe(follow);
  follow();
  return () => {
    leave();
    clock.once = false;
    quiet();
    release();
  };
}
