"use client";

import { useEffect, useState } from "react";
import { setSound, useSound } from "@/lib/client/sound";
import { narrate } from "@/lib/explainer/narration";
import { pageReader } from "@/lib/voice/speech";
import { useQuiet } from "../ask/ask-provider";
import type { ExplainerPlayer } from "./use-explainer";

export type SoundState = "none" | "off" | "loading" | "on" | "failed";

/**
 * Sound for one player: a real recording or nothing. The browser's own voice
 * is never used here. Clinic mode has no sound at all.
 */
export function useNarration({ clock, explainer }: ExplainerPlayer): { state: SoundState; toggle: () => void } {
  const quiet = useQuiet(), wanted = useSound();
  const src = quiet ? null : (explainer.track?.src ?? null);
  const [ready, setReady] = useState<{ src: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!src || !wanted) return;
    let stop = () => {}, address = "";
    const abort = new AbortController();
    const fail = () => !abort.signal.aborted && setReady({ src, ok: false });
    // The whole file first, so seeking works at once and never waits.
    fetch(src, { signal: abort.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("missing"))))
      .then((blob) => {
        address = URL.createObjectURL(blob);
        const voice = new Audio(address);
        voice.preservesPitch = true;
        pageReader().stop();
        stop = narrate(clock, voice, fail);
        setReady({ src, ok: true });
      })
      .catch(fail);
    return () => {
      abort.abort();
      stop();
      if (address) URL.revokeObjectURL(address);
      setReady(null);
    };
  }, [src, wanted, clock]);
  const state: SoundState = !src ? "none" : !wanted ? "off" : ready?.src !== src ? "loading" : ready.ok ? "on" : "failed";
  return { state, toggle: () => setSound(!wanted) };
}
