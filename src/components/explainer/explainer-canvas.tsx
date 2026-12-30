"use client";

import { memo, useEffect, useId, useMemo, useState } from "react";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { ExplainerClock } from "@/lib/explainer/clock";
import { sceneTime } from "@/lib/explainer/steps";
import { createLatest } from "@/lib/viewer/latest";
import { H, Paints, W, type Label, type Paint, type Scene } from "./kit";
import { SCENES } from "@/components/explainer/scenes";
import { useClockTime } from "./use-explainer";

/** Comparisons are drawn on a wider board. */
export const PAIR_H = 500;
const cache = new Map<string, Scene>();
/** A stalled download should not say "Loading…" for ever. */
const PATIENCE = 8000;
type Loaded = { id: string; scene: Scene | null; failed: boolean };

function useScene({ id, sceneId, pair }: ExplainerContent, attempt: number): Loaded {
  const [latest] = useState(createLatest);
  const [loaded, setLoaded] = useState<Loaded>({ id, scene: cache.get(id) ?? null, failed: false });
  useEffect(() => {
    const load = SCENES[sceneId];
    void latest.run(
      () => (cache.has(id) ? Promise.resolve(cache.get(id)!) : load ? load(pair) : Promise.reject(new Error("No scene"))),
      (scene) => {
        cache.set(id, scene);
        setLoaded({ id, scene, failed: false });
      },
      () => setLoaded({ id, scene: null, failed: true }),
    );
    // If the drawing arrives after this, it still replaces the message.
    const slow = window.setTimeout(() => !cache.has(id) && setLoaded({ id, scene: null, failed: true }), PATIENCE);
    return () => {
      window.clearTimeout(slow);
      latest.cancel();
    };
  }, [id, sceneId, pair, latest, attempt]);
  // Never show one method's picture under another method's name.
  return loaded.id === id ? loaded : { id, scene: cache.get(id) ?? null, failed: false };
}

/**
 * Draws one moment. The whole picture is a function of the clock, so the only
 * thing that updates while playing is this drawing and its labels.
 */
export const ExplainerCanvas = memo(function ExplainerCanvas({ explainer, clock, lit = null }: { explainer: ExplainerContent; clock: ExplainerClock; /** A label to point at, for "Show me". */ lit?: string | null }) {
  const [attempt, setAttempt] = useState(0);
  const { scene, failed } = useScene(explainer, attempt);
  const uid = useId().replace(/[^\w-]/g, "");
  const paint = useMemo((): Paint => ({ id: (name) => `${uid}-${name}`, url: (name) => `url(#${uid}-${name})` }), [uid]);
  const time = useClockTime(clock);
  const fade = ExplainerClock.fade(time, explainer.duration);

  if (!scene) {
    return (
      <div className="absolute inset-0 grid place-items-center p-6 text-center">
        {failed ? (
          <div role="alert">
            <p>The animation didn’t load. The words are below.</p>
            <button type="button" onClick={() => setAttempt((n) => n + 1)} className="link-action">
              Try again
            </button>
          </div>
        ) : (
          <p className="text-ink-soft">Loading…</p>
        )}
      </div>
    );
  }

  const opening = fade.end === 0;
  const { art, labels } = scene(opening ? 0 : sceneTime(explainer.steps, Math.min(time, explainer.duration)), paint);
  const high = explainer.pair ? PAIR_H : H;
  const strength = opening ? fade.start : fade.end;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${high}`} role="img" aria-label={explainer.description} className="absolute inset-0 size-full" data-scene={explainer.sceneId}>
        <Paints paint={paint} />
        {/* The end clears before the start appears. Nothing is ever played backwards. */}
        <g opacity={strength < 1 ? strength : undefined}>{art}</g>
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((l, i) => (
          <SceneLabel key={i} high={high} label={l} strength={strength} lit={lit !== null && l.text.toLowerCase().includes(lit)} />
        ))}
      </div>
    </>
  );
});

function SceneLabel({ label, strength, lit, high }: { high: number; label: Label; strength: number; lit: boolean }) {
  const show = label.show * strength;
  if (show < 0.03) return null;
  if (label.wrap || label.plain)
    return (
      <span className="scene-label" data-wrap={label.wrap || undefined} data-plain={label.plain || undefined} style={{ opacity: show, left: `${(label.x / W) * 100}%`, top: `${(label.y / high) * 100}%` }}>
        {label.text}
      </span>
    );
  return (
    <span
      className="scene-label"
      data-ask-object={label.text}
      data-lit={lit || undefined}
      style={{
        opacity: show,
        // Stay inside the frame, however narrow it is.
        left: `clamp(${label.text.length * 0.27 + 0.9}em, ${(label.x / W) * 100}%, calc(100% - ${label.text.length * 0.27 + 0.9}em))`,
        top: `clamp(1.2em, ${(label.y / high) * 100}%, calc(100% - 1.2em))`,
      }}
    >
      {label.text}
    </span>
  );
}
