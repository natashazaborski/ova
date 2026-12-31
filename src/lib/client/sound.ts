"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether animations are read aloud. Nothing makes a sound until someone
 * presses Play, and the switch beside it says "Sound on" before they do.
 * Clinic mode is silent. Kept for this visit only, and never stored.
 */
let on = true;
const listeners = new Set<() => void>();
export const setSound = (next: boolean) => {
  on = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSound = () => useSyncExternalStore(subscribe, () => on, () => true);
