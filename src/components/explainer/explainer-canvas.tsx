"use client";

import { memo, useEffect, useId, useMemo, useState } from "react";
import type { ExplainerContent } from "@/lib/explainer/captions";
import { ExplainerClock } from "@/lib/explainer/clock";
import { createLatest } from "@/lib/viewer/latest";
import { H, Paints, W, type Label, type Paint, type Scene } from "./kit";
import { SCENES } from "@/components/explainer/scenes";
import { useClockTime } from "./use-explainer";

const cache = new Map<string, Scene>();
/** A stalled download should not say "Loading…" for ever. */
const PATIENCE = 8000;
type Loaded = { id: string; scene: Scene | null; failed: boolean };

function useScene(id: ExplainerContent["sceneId"], attempt: number): Loaded {
  const [latest] = useState(createLatest);
  const [loaded, setLoaded] = useState<Loaded>({ id, scene: cache.get(id) ?? null, failed: false });
  useEffect(() => {
    const load = SCENES[id];
    void latest.run(
      () => (cache.has(id) ? Promise.resolve(cache.get(id)!) : load ? load() : Promise.reject(new Error("No scene"))),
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
  }, [id, latest, attempt]);
  // Never show one method's picture under another method's name.
  return loaded.id === id ? loaded : { id, scene: cache.get(id) ?? null, failed: false };
}

/**
 * Draws one moment. The whole picture is a function of the clock, so the only
 * thing that updates while playing is this drawing and its labels.
 */
export const ExplainerCanvas = memo(function ExplainerCanvas({ explainer, clock }: { explainer: ExplainerContent; clock: ExplainerClock }) {
  const [attempt, setAttempt] = useState(0);
  const { scene, failed } = useScene(explainer.sceneId, attempt);
  const uid = useId().replace(/[^\w-]/g, "");
  const paint = useMemo((): Paint => ({ id: (name) => `${uid}-${name}`, url: (name) => `url(#${uid}-${name})` }), [uid]);
  const time = useClockTime(clock);
  const fade = ExplainerClock.fade(time, explainer.duration);

  if (!scene) {
    return (
      <div className="absolute inset-0 grid place-items-center p-6 text-center">
        {failed ? (
          <div role="alert">
            <p>The animation didn’t load. The steps are written below.</p>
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
  const { art, labels } = scene(opening ? 0 : Math.min(time, explainer.duration), paint);
  const strength = opening ? fade.start : fade.end;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={explainer.description} className="absolute inset-0 size-full" data-scene={explainer.sceneId}>
        <Paints paint={paint} />
        {/* The end clears before the start appears. Nothing is ever played backwards. */}
        <g opacity={strength < 1 ? strength : undefined}>{art}</g>
      </svg>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {labels.map((l, i) => (
          <SceneLabel key={i} label={l} strength={strength} />
        ))}
      </div>
    </>
  );
});

function SceneLabel({ label, strength }: { label: Label; strength: number }) {
  const show = label.show * strength;
  if (show < 0.03) return null;
  return (
    <span
      className="scene-label"
      style={{
        opacity: show,
        // Stay inside the frame, however narrow it is.
        left: `clamp(${label.text.length * 0.27 + 0.9}em, ${(label.x / W) * 100}%, calc(100% - ${label.text.length * 0.27 + 0.9}em))`,
        top: `clamp(1.2em, ${(label.y / H) * 100}%, calc(100% - 1.2em))`,
      }}
    >
      {label.text}
    </span>
  );
}
