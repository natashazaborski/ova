"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { setSound, useSound } from "@/lib/client/sound";
import { narrate } from "@/lib/explainer/narration";
import { pageReader } from "@/lib/voice/speech";
import { useQuiet } from "../ask/ask-provider";
import type { ExplainerPlayer } from "./use-explainer";

/** Sound for one player. Uses a voice on this device. Clinic mode has none. */
export function useNarration({ clock, explainer }: ExplainerPlayer) {
  const quiet = useQuiet(), wanted = useSound(), reader = pageReader();
  const state = useSyncExternalStore(reader.subscribe, () => (reader.voice ? (reader.failed ? "failed" : "ready") : "none"), () => "none");
  const able = !quiet && state !== "none", on = able && wanted;
  const captions = useMemo(() => explainer.text.map((t) => t.caption), [explainer]);
  useEffect(() => (on ? narrate(clock, explainer.steps, captions, reader) : undefined), [on, clock, explainer, captions, reader]);
  return { able, on, failed: on && state === "failed", set: setSound };
}
