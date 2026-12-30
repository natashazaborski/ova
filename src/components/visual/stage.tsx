"use client";

import { Fragment } from "react";
import { cameraFor, isIud, project, spotFor, STAGE, type SceneSubject } from "@/lib/visual/geometry";
import type { TargetId, ViewId } from "@/lib/visual/registry";
import { useLit } from "../art/lit";
import { IudObject, OBJECTS } from "../art/objects";
import { Uterus } from "../art/uterus";

export type StageTarget = { id: TargetId; name: string; view: ViewId };

const percent = (n: number) => `${(n / STAGE) * 100}%`;

/**
 * Draws a scene from plain state and reports what was picked. It decides
 * nothing itself, so a 3D canvas can take these same props later.
 */
export function Stage({
  subject,
  view,
  targetId,
  targets,
  thinLining = false,
  label,
  onSelect,
}: {
  subject: SceneSubject;
  view: ViewId;
  targetId: TargetId | null;
  targets: StageTarget[];
  thinLining?: boolean;
  label: string;
  onSelect: (id: TargetId) => void;
}) {
  const { lit, defs } = useLit();
  const camera = cameraFor(subject, view, targetId);
  const body = view !== "object";
  const iud = isIud(subject);
  const Shape = subject === "anatomy" || iud ? null : OBJECTS[subject];
  const pill = subject === "anatomy" ? "px-[9px] text-[min(0.875rem,3.5vw)]" : "px-[12px] text-[min(0.9375rem,4.2vw)]";
  const moving = { transition: "transform 460ms cubic-bezier(.3,.7,.2,1)" };

  const spots = targets
    .filter((t) => t.view === view || (subject === "anatomy" && body))
    .flatMap((t) => {
      const spot = spotFor(subject, t.id, view);
      if (!spot) return [];
      const at = project(spot.at, camera);
      const visible = at.x > 20 && at.x < STAGE - 20 && at.y > 20 && at.y < STAGE - 20;
      return visible ? [{ ...t, at, label: spot.label, on: t.id === targetId }] : [];
    });

  return (
    <div className="stage relative aspect-square w-full" data-subject={subject} data-view={view} data-target={targetId ?? ""}>
      <svg viewBox={`0 0 ${STAGE} ${STAGE}`} role="img" aria-label={label} className="stage-scene absolute inset-0 size-full">
        {defs}
        <g
          style={{
            ...moving,
            transform: `translate(${STAGE / 2 - camera.x * camera.scale}px, ${STAGE / 2 - camera.y * camera.scale}px) scale(${camera.scale})`,
          }}
        >
          <g className="transition-opacity duration-500" style={{ opacity: body ? 1 : 0 }}>
            <Uterus active={body ? targetId : null} thinLining={thinLining} />
          </g>
          {subject === "ring" && (
            <g className="transition-opacity duration-500" style={{ opacity: body ? 1 : 0 }} fill="none">
              <ellipse cx="320" cy="446" rx="27" ry="14" stroke="#A8978F" strokeWidth="10" />
              <ellipse cx="320" cy="446" rx="27" ry="14" stroke="#FBF7F2" strokeWidth="8" />
            </g>
          )}
          {iud && (
            <g>
              {/* Curled when held, straight when in place. */}
              <g fill="none" stroke="#5F535B" strokeWidth="1.1" strokeLinecap="round">
                <path className="transition-opacity duration-500" style={{ opacity: body ? 1 : 0 }} d="M319.2 300C318 350 317 390 314 436M320.8 300C322 350 323 392 327 440" />
                <path className="transition-opacity duration-500" style={{ opacity: body ? 0 : 1 }} d="M319.2 302C318 316 315 326 310 337M320.8 302C322 316 324 328 328 339" />
              </g>
              {/* Both devices share one position, so switching compares like with like. */}
              {(["copper", "hormonal"] as const).map((kind) => {
                const shown = subject === `${kind}-iud`;
                return (
                  <g key={kind} transform="translate(320 252) scale(.8)" className="transition-opacity duration-300" style={{ opacity: shown ? 1 : 0 }}>
                    <IudObject kind={kind} strings={false} highlight={shown && (targetId === "coil" || targetId === "reservoir")} />
                  </g>
                );
              })}
            </g>
          )}
        </g>
        {Shape && (
          <g style={{ ...moving, transition: `${moving.transition}, opacity 400ms`, opacity: body ? 0 : 1, transform: `translate(320px, 320px) scale(${body ? 2 : 2.7})` }}>
            <ellipse cy="98" rx="74" ry="7" fill={lit("shadow")} />
            <Shape />
          </g>
        )}
      </svg>
      {/* Leader lines stay in stage units, so they never scale. */}
      <svg viewBox={`0 0 ${STAGE} ${STAGE}`} aria-hidden="true" className="pointer-events-none absolute inset-0 size-full">
        <g fill="none" stroke="#23685F">
          {spots.map((s) => (
            <Fragment key={`${view}-${s.id}`}>
              <path
                className="stage-leader"
                pathLength={1}
                d={`M${s.at.x} ${s.at.y}L${s.label.x} ${s.label.y}`}
                strokeWidth={s.on ? 2.4 : 1.3}
                opacity={targetId && !s.on ? 0.3 : s.on ? 1 : 0.65}
              />
              {s.on && (
                <g transform={`translate(${s.at.x} ${s.at.y})`}>
                  <g className="stage-reticle" strokeWidth="1.8">
                    <circle r="21" />
                    <path d="M0-29V-21M29 0H21M0 29V21M-29 0H-21" />
                  </g>
                </g>
              )}
              <circle cx={s.at.x} cy={s.at.y} r={s.on ? 6 : 5} fill="#23685F" stroke="#fff" strokeWidth="2" opacity={targetId && !s.on ? 0.5 : 1} />
            </Fragment>
          ))}
        </g>
      </svg>

      {spots.map((s) => (
        <Fragment key={`${view}-${s.id}`}>
          {/* The point on the drawing. The label below is the named, focusable control. */}
          <span
            aria-hidden="true"
            data-hotspot={s.id}
            data-ask-object={s.name}
            onClick={() => onSelect(s.id)}
            className="absolute size-[48px] -translate-1/2 cursor-pointer rounded-full"
            style={{ left: percent(s.at.x), top: percent(s.at.y) }}
          />
          <button
            type="button"
            aria-pressed={s.on}
            data-ask-object={s.name}
            onClick={() => onSelect(s.id)}
            className={`stage-label absolute min-h-[44px] -translate-1/2 rounded-full border-[1.5px] ${pill} leading-tight font-semibold whitespace-nowrap transition-colors ${s.on ? "border-action bg-action text-white" : "border-action/40 bg-surface text-action hover:border-action"}`}
            style={{ left: percent(s.label.x), top: percent(s.label.y) }}
          >
            {s.name}
          </button>
        </Fragment>
      ))}
    </div>
  );
}
