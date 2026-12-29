"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Seconds of warning before a quiet visit ends. */
export const WARNING_SECONDS = 45;
const TOUCHES = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const;

/**
 * Counts from the last touch by the clock on the wall, so a tablet that slept
 * ends the visit the moment it wakes. Once the warning is up, only "Keep
 * presenting" will do. A stray touch from the next person is not a yes.
 */
export function useIdle(minutes: number, active: boolean, onEnd: () => void) {
  const [left, setLeft] = useState<number | null>(null);
  const last = useRef(0);
  const warned = useRef(false);
  const latest = useRef(onEnd);
  useEffect(() => {
    latest.current = onEnd;
  });
  const keep = useCallback(() => {
    last.current = Date.now();
    warned.current = false;
    setLeft(null);
  }, []);

  useEffect(() => {
    if (!active) return;
    last.current = Date.now();
    warned.current = false;
    const touch = () => {
      if (!warned.current) last.current = Date.now();
    };
    const check = () => {
      const remaining = Math.ceil(minutes * 60 - (Date.now() - last.current) / 1000);
      if (remaining <= 0) {
        warned.current = false;
        setLeft(null);
        latest.current();
      } else if (remaining <= WARNING_SECONDS) {
        warned.current = true;
        setLeft(remaining);
      }
    };
    TOUCHES.forEach((t) => window.addEventListener(t, touch, { passive: true }));
    const timer = window.setInterval(check, 1000);
    document.addEventListener("visibilitychange", check);
    return () => {
      TOUCHES.forEach((t) => window.removeEventListener(t, touch));
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      setLeft(null);
    };
  }, [active, minutes]);

  return { left: active ? left : null, keep };
}
