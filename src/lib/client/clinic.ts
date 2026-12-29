"use client";

import { runningClock } from "../explainer/clock";
import type { MethodId } from "../content/ids";
import { forgetIntro } from "../voice/session";
import { forgetPoses } from "@/components/viewer/memory";
import { clearReturnPoint } from "./return-point";
import { clearQuestions } from "./visit-list";

/**
 * One visit on a shared device. It lives in this page's memory and nowhere
 * else: not the address, the browser history or storage. `session` counts up,
 * and the whole workspace is keyed by it, so ending one throws every part of
 * it away at once.
 */
export type ClinicView = "start" | "show" | "compare" | "take-home";
export type ClinicState = { session: number; ids: MethodId[]; view: ClinicView };

let state: ClinicState = { session: 1, ids: [], view: "start" };
const listeners = new Set<() => void>();
const set = (next: ClinicState) => {
  state = next;
  listeners.forEach((l) => l());
};
const FIRST = state;

export const clinic = {
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
  get: () => state,
  getServer: () => FIRST,
  begin: (ids: MethodId[], view: ClinicView = "show") => set({ ...state, ids: [...new Set(ids)].slice(0, 2), view }),
  show: (view: ClinicView) => state.ids.length > 0 && set({ ...state, view }),
  /** Forgets what earlier use left in memory. Leaves a visit in progress alone. */
  tidy: () => {
    runningClock()?.pause();
    window.speechSynthesis?.cancel();
    window.getSelection()?.removeAllRanges();
    if (typeof CSS !== "undefined") CSS.highlights?.clear();
    forgetPoses();
    forgetIntro();
    clearQuestions();
    clearReturnPoint();
    document.querySelectorAll("[data-print-frame]").forEach((frame) => frame.remove());
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  },
  /** Everything Ova remembers about this visit. Safe to call at any time. */
  end: () => {
    clinic.tidy();
    set({ session: state.session + 1, ids: [], view: "start" });
  },
};

const CHANNEL = "ova-clinic";
/** Ending a visit in one tab ends it in every Ova tab on this device. */
export function tellOtherTabs() {
  if (typeof BroadcastChannel === "undefined") return;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage("end");
  channel.close();
}
export function whenOtherTabsEnd(run: () => void) {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = run;
  return () => channel.close();
}
