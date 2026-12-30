import type { ExplainerClock } from "./clock";

/** The few things a recording has to do. A browser audio element does them all. */
export type Voice = {
  currentTime: number;
  playbackRate: number;
  readonly paused: boolean;
  readonly ended: boolean;
  play: () => Promise<void>;
  pause: () => void;
};

/**
 * Plays a recording with a picture. The voice leads and the picture follows
 * it, so they cannot drift. Pause, seek, replay and speed all come from the
 * player's one clock. If the recording cannot play, the picture carries on
 * without it, and `onFail` says so. No other voice ever takes over.
 */
export function narrate(clock: ExplainerClock, voice: Voice, onFail: () => void): () => void {
  let jumps = -1, failed = false, starting = false;
  const fail = () => {
    if (failed) return;
    failed = true;
    voice.pause();
    clock.follow = null;
    onFail();
  };
  const start = () => {
    if (starting) return;
    starting = true;
    voice.play().then(() => {
      starting = false;
      // Paused again while it was still getting ready.
      if (!clock.playing) voice.pause();
    }, () => {
      starting = false;
      if (clock.playing) fail();
    });
  };
  const follow = () => {
    if (failed) return;
    if (!clock.playing) return voice.pause();
    voice.playbackRate = clock.rate;
    if (clock.jumps !== jumps) {
      jumps = clock.jumps;
      voice.currentTime = clock.time;
      start();
    }
  };
  // At the end the voice stops by itself. The picture then finishes too.
  clock.follow = () => (voice.ended ? clock.duration : voice.paused || starting ? null : voice.currentTime);
  clock.once = true;
  const leave = clock.subscribe(follow);
  follow();
  return () => {
    leave();
    voice.pause();
    clock.once = false;
    clock.follow = null;
  };
}
