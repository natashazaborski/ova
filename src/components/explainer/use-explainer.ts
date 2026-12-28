"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { runExplainerAction, type ExplainerAction } from "@/lib/explainer/actions";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { ExplainerClock } from "@/lib/explainer/clock";
import { matchingStep, stepAt, type Anchor } from "@/lib/explainer/steps";

export type ExplainerPlayer = {
  explainer: ExplainerContent;
  versions: ExplainerContent[];
  clock: ExplainerClock;
  act: (action: ExplainerAction) => boolean;
  /** Swaps the version or method, paused, at the same idea. */
  select: (id: string, anchor?: Anchor) => void;
};

/** One playhead per version, so each keeps its place while others are open. */
export function useExplainer(versions: ExplainerContent[], first?: { id: string; anchor: Anchor }): ExplainerPlayer | null {
  const [id, setId] = useState(first?.id ?? versions[0]?.id);
  const [clocks] = useState(() => new Map(versions.map((e) => {
    const clock = new ExplainerClock(e.duration);
    if (first?.id === e.id) {
      const step = matchingStep(e, first.anchor);
      clock.park(step.still, step.start);
    }
    return [e.id, clock] as const;
  })));
  const explainer = versions.find((e) => e.id === id) ?? versions[0];
  const clock = explainer && clocks.get(explainer.id);

  const select = useCallback(
    (nextId: string, anchor?: Anchor) => {
      const next = versions.find((e) => e.id === nextId), target = clocks.get(nextId);
      if (!next || !target || !explainer || !clock || nextId === explainer.id) return;
      clock.pause();
      const same = anchor ?? explainer.steps[stepAt(explainer.steps, clock.time)].anchor;
      // Untouched figures open on their first frame, not in mid-story.
      if (anchor || clock.time > 0) {
        const step = same ? matchingStep(next, same) : null;
        if (step) target.park(step.still, step.start);
        else target.seek(0);
      }
      setId(nextId);
    },
    [versions, clocks, explainer, clock],
  );
  const act = useCallback((action: ExplainerAction) => (clock && explainer ? runExplainerAction(clock, explainer, action) : false), [clock, explainer]);

  // Stop for a hidden tab, and when Next hides or removes the page.
  useEffect(() => {
    const all = [...clocks.values()];
    const stop = () => all.forEach((c) => c.pause());
    const hidden = () => document.hidden && stop();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      stop();
    };
  }, [clocks]);

  return useMemo(() => (explainer && clock ? { explainer, versions, clock, act, select } : null), [explainer, versions, clock, act, select]);
}

export const useClockTime = (clock: ExplainerClock) =>
  useSyncExternalStore(
    clock.subscribe,
    () => clock.time,
    () => 0,
  );

/** Changes only when the step, play state or loop setting changes. */
export function useClockState(player: ExplainerPlayer) {
  const { clock, explainer } = player;
  const read = () => `${stepAt(explainer.steps, clock.time)}|${clock.playing ? 1 : 0}|${clock.loop ? 1 : 0}|${clock.time > 0 ? 1 : 0}`;
  const [step, playing, loop, started] = useSyncExternalStore(clock.subscribe, read, () => "0|0|1|0").split("|").map(Number);
  return { step, playing: Boolean(playing), loop: Boolean(loop), started: Boolean(started) };
}
