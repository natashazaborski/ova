"use client";

import { useSyncExternalStore } from "react";

/**
 * Whether animations are read aloud. Off until someone asks, because a phone
 * that starts talking in a waiting room tells everyone what is on it. Kept for
 * this visit only, and never stored.
 */
let on = false;
const listeners = new Set<() => void>();
export const setSound = (next: boolean) => {
  on = next;
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useSound = () => useSyncExternalStore(subscribe, () => on, () => false);
