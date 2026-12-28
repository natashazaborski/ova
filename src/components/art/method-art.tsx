"use client";

import type { MethodId } from "@/lib/content/ids";
import { useLit } from "./lit";
import { OBJECTS } from "./objects";

/** Drawings differ in height, so each gets a scale that looks equal. */
const FIT: Partial<Record<MethodId, { scale: number; y: number }>> = {
  "copper-iud": { scale: 0.86, y: -14 },
  "hormonal-iud": { scale: 0.86, y: -14 },
  "combined-pill": { scale: 0.92, y: 0 },
  "mini-pill": { scale: 0.92, y: 0 },
  ring: { scale: 0.95, y: 0 },
  condoms: { scale: 1, y: 4 },
  implant: { scale: 0.92, y: 4 },
  permanent: { scale: 0.88, y: 0 },
};

/**
 * One method as a floating object with a soft shadow, and no box around it.
 * Decorative by default, because a visible name always sits beside it.
 */
export function MethodArt({ id, label, className = "" }: { id: MethodId; label?: string; className?: string }) {
  const { lit, defs } = useLit();
  const Shape = OBJECTS[id];
  const { scale, y } = FIT[id] ?? { scale: 0.95, y: 0 };
  return (
    <svg
      viewBox="-105 -88 210 186"
      className={`block ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-art={id}
    >
      {defs}
      <ellipse className="art-shadow" cy="86" rx="70" ry="8" fill={lit("shadow")} />
      <g className="art-object">
        <g transform={`translate(0 ${y}) scale(${scale})`}>
          <Shape />
        </g>
      </g>
    </svg>
  );
}
