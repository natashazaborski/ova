"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { runExplainerAction, type ExplainerAction } from "@/lib/explainer/actions";
import type { FigureOrder, SceneInfo } from "@/lib/ask/commands";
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
  /** Opens a version on one step, still or playing just that step. */
  cue: (id: string, stepId: string, play?: boolean) => boolean;
  /** Opens a version from its beginning, paused. */
  open: (id: string) => void;
  save: () => () => void;
};

/** One playhead per version, so each keeps its place while others are open. */
export function useExplainer(versions: ExplainerContent[], first?: string): ExplainerPlayer | null {
  const [id, setId] = useState(first ?? versions[0]?.id);
  const [clocks] = useState(() => new Map(versions.map((e) => [e.id, new ExplainerClock(e.duration)] as const)));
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

  const cue = useCallback(
    (nextId: string, stepId: string, play = false) => {
      const target = clocks.get(nextId), step = versions.find((e) => e.id === nextId)?.steps.find((s) => s.id === stepId);
      if (!target || !step) return false;
      if (target !== clock) clock?.pause();
      if (play) target.playPart(step.start, step.end);
      else {
        target.pause();
        target.park(step.still, step.start);
      }
      setId(nextId);
      return true;
    },
    [versions, clocks, clock],
  );
  const open = useCallback((nextId: string) => {
    clocks.forEach((c) => c.pause());
    clocks.get(nextId)?.seek(0);
    setId(nextId);
  }, [clocks]);
  const save = useCallback(() => {
    const times = [...clocks].map(([key, c]) => [key, c.time] as const);
    return () => {
      for (const [key, time] of times) {
        const c = clocks.get(key)!;
        c.pause();
        if (c.time !== time) c.seek(time);
      }
      setId(id);
    };
  }, [clocks, id]);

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

  return useMemo(() => (explainer && clock ? { explainer, versions, clock, act, select, cue, open, save } : null), [explainer, versions, clock, act, select, cue, open, save]);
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
  const read = () => `${stepAt(explainer.steps, clock.time)}|${clock.playing ? 1 : 0}|${clock.loop ? 1 : 0}|${clock.time > 0 ? 1 : 0}|${clock.rate}`;
  const [step, playing, loop, started, rate] = useSyncExternalStore(clock.subscribe, read, () => "0|0|0|0|1").split("|").map(Number);
  return { step, playing: Boolean(playing), loop: Boolean(loop), started: Boolean(started), rate };
}

/** What an animation says about itself when nothing else shares its frame. */
export function motionScene(figure: string, { explainer, clock }: ExplainerPlayer): SceneInfo {
  const index = stepAt(explainer.steps, clock.time);
  return { figure: `${figure}|${explainer.id}`, kind: "motion", view: "motion", part: null, parts: [], step: { name: explainer.steps[index].name, index, count: explainer.steps.length, delivery: clock.time > 0 && explainer.steps[index].anchor === "delivery" }, can3d: false, solidParts: [] };
}
export function orderPlayer({ explainer, clock, act, cue }: ExplainerPlayer, order: FigureOrder) {
  if (order.do === "step") act({ type: "step", to: order.by === 1 ? "next" : "previous" });
  if (order.do === "replay") cue(explainer.id, explainer.steps[stepAt(explainer.steps, clock.time)].id, true);
}
