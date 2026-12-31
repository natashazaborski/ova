"use client";

import { useCallback, useEffect, useState } from "react";
import { setSound, useSound } from "@/lib/client/sound";
import { narrate } from "@/lib/explainer/narration";
import { pageReader } from "@/lib/voice/speech";
import { useQuiet } from "../ask/ask-provider";
import type { ExplainerPlayer } from "./use-explainer";

export type SoundState = "none" | "off" | "on" | "failed";

/**
 * Sound for one player: a real recording or nothing. The browser's own voice
 * is never used here. Clinic mode has no sound at all.
 *
 * The audio element is ready before anyone presses Play, so the press itself
 * starts it. Browsers refuse sound that starts any later than that. Nothing
 * is downloaded until then.
 */
export function useNarration({ clock, explainer }: ExplainerPlayer): { state: SoundState; toggle: () => void; retry: () => void } {
  const quiet = useQuiet(), wanted = useSound();
  const src = quiet ? null : (explainer.track?.src ?? null);
  const [tries, setTries] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!src || !wanted) return;
    const voice = new Audio();
    voice.preload = "none";
    voice.preservesPitch = true;
    voice.src = src;
    let gone = false;
    const fail = () => {
      if (!gone) setFailed(src);
    };
    const stop = narrate(clock, voice, fail);
    // A file that breaks part way ends the sound, and the picture carries on.
    const broke = () => {
      stop();
      fail();
    };
    voice.addEventListener("error", broke);
    // One voice at a time.
    const hush = () => clock.playing && pageReader().stop();
    const leave = clock.subscribe(hush);
    return () => {
      gone = true;
      voice.removeEventListener("error", broke);
      leave();
      stop();
      voice.removeAttribute("src");
      voice.load();
    };
  }, [src, wanted, clock, tries]);
  const retry = useCallback(() => {
    clock.pause();
    setFailed(null);
    setTries((n) => n + 1);
  }, [clock]);
  const state: SoundState = !src ? "none" : !wanted ? "off" : failed === src ? "failed" : "on";
  return { state, toggle: () => (setFailed(null), setSound(!wanted)), retry };
}
