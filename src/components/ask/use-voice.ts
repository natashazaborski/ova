"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { browserVoice, mockVoice, VoiceSession } from "@/lib/voice/session";
import type { Transcript, VoiceMode } from "@/lib/voice/types";

/** One recorder for as long as the composer is on screen, and no longer. */
export function useVoice(mode: VoiceMode, onTranscript: (transcript: Transcript) => void) {
  const [sessions] = useState(() => ({ live: new VoiceSession(browserVoice), mock: new VoiceSession(mockVoice) }));
  const session = mode === "mock" ? sessions.mock : sessions.live;
  useEffect(() => session.handTo(onTranscript));
  const state = useSyncExternalStore(session.subscribe, () => session.state, () => session.state);
  useEffect(() => {
    const hidden = () => document.hidden && session.hide();
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("pagehide", session.discard);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("pagehide", session.discard);
      session.discard();
    };
  }, [session]);
  return { session, state };
}
