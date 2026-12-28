"use client";

import { useState } from "react";
import { IudObject } from "./objects";

export type StructureId = "ovary" | "tube" | "uterus" | "lining" | "cervix" | "vagina" | "device";
export type FigureDevice = "copper" | "hormonal" | "ring" | null;
export type FigureStructure = { id: StructureId; name: string; definition?: string };

const MARKERS: Record<StructureId, [number, number]> = {
  tube: [470, 112],
  ovary: [558, 306],
  uterus: [320, 112],
  lining: [444, 322],
  cervix: [236, 374],
  vagina: [414, 474],
  device: [202, 306],
};

const TARGETS: Record<StructureId, [number, number]> = {
  tube: [478, 141],
  ovary: [526, 274],
  uterus: [320, 156],
  lining: [357, 262],
  cervix: [290, 374],
  vagina: [362, 474],
  device: [312, 262],
};

const TEAL = "#23685F";

/**
 * A simplified, front-facing 2D diagram. Structures can be picked from the
 * list (keyboard and touch) or on the drawing. The list is the full text
 * equivalent, so nothing depends on seeing or tapping the drawing.
 */
export function AnatomyFigure({
  structures,
  device = null,
  label,
  initial = null,
}: {
  structures: FigureStructure[];
  device?: FigureDevice;
  label: string;
  initial?: StructureId | null;
}) {
  const [active, setActive] = useState<StructureId | null>(initial);
  const toggle = (id: StructureId) => setActive((current) => (current === id ? null : id));
  const has = (id: StructureId) => structures.some((s) => s.id === id);

  /** Outline the active part and quieten the others. */
  const part = (id: StructureId) => ({
    onClick: has(id) ? () => toggle(id) : undefined,
    className: `transition-opacity duration-200 ${has(id) ? "cursor-pointer" : ""}`,
    opacity: active && active !== id && !(active === "device" && id === "lining") ? 0.6 : 1,
  });
  const outline = (id: StructureId, base: string, width = 2) =>
    active === id ? { stroke: TEAL, strokeWidth: 5 } : { stroke: base, strokeWidth: width };

  const side = (
    <>
      <g {...part("tube")} fill="none" strokeLinecap="round">
        <path d="M404 176C440 138 500 126 540 158C562 178 562 200 550 216" stroke={active === "tube" ? TEAL : "#BE7F7A"} strokeWidth={active === "tube" ? 24 : 19} />
        <path d="M404 176C440 138 500 126 540 158C562 178 562 200 550 216" stroke="#DDA09A" strokeWidth="15" />
        <path d="M549 214C540 224 534 228 526 232M551 216C548 228 546 234 541 243M553 215C558 226 560 234 560 243" stroke="#DDA09A" strokeWidth="8" />
      </g>
      <path d="M412 214C436 226 454 238 476 252" fill="none" stroke="#D9B6A4" strokeWidth="7" strokeLinecap="round" />
      <g {...part("ovary")}>
        <ellipse cx="508" cy="262" rx="38" ry="26" fill="#E8C3AA" transform="rotate(-10 508 262)" {...outline("ovary", "#C99F86")} />
        <g fill="#F3DCCB">
          <circle cx="492" cy="258" r="6" />
          <circle cx="522" cy="272" r="5" />
          <circle cx="527" cy="253" r="4" />
        </g>
      </g>
    </>
  );

  return (
    <div className="grid gap-5 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] sm:items-center">
      <svg viewBox="50 90 540 440" role="img" aria-label={label} className="block w-full rounded-card bg-canvas">
        {side}
        <g transform="translate(640 0) scale(-1 1)">{side}</g>

        <g {...part("vagina")}>
          <path d="M270 372C262 420 268 470 272 520H368C372 470 378 420 370 372Z" fill="#D69B9F" {...outline("vagina", "#B97C82")} />
          <path d="M288 384C284 430 288 474 291 519H349C352 474 356 430 352 384Z" fill="#EFCFCF" />
        </g>

        <g {...part("uterus")}>
          <path
            d="M320 134C378 132 426 156 428 196C430 242 374 288 362 340H278C266 288 210 242 212 196C214 156 262 132 320 134Z"
            fill="#CD8888"
            strokeLinejoin="round"
            {...outline("uterus", "#AE6B6F")}
          />
        </g>
        <g {...part("cervix")}>
          <path d="M278 338H362C360 356 364 374 360 392C354 410 332 412 320 412C308 412 286 410 280 392C276 374 280 356 278 338Z" fill="#C27C85" strokeLinejoin="round" {...outline("cervix", "#A2626C")} />
        </g>

        <g {...part("lining")}>
          <path d="M252 182C292 194 348 194 388 182C380 226 340 268 331 338H309C300 268 260 226 252 182Z" fill="#A95865" strokeLinejoin="round" {...outline("lining", "#A95865")} />
          <path d="M266 194C300 202 340 202 374 194C364 228 334 262 325 338H315C306 262 276 228 266 194Z" fill="#F2DAD8" />
        </g>
        <path d="M320 334V410" stroke="#EFCFCF" strokeWidth="9" strokeLinecap="round" />

        {(device === "copper" || device === "hormonal") && (
          <g {...part("device")}>
            <path d="M319 300C318 350 317 390 314 436M321 300C322 350 323 392 327 440" fill="none" stroke="#5F535B" strokeWidth="1.8" strokeLinecap="round" />
            <g transform="translate(320 252) scale(.8)">
              {active === "device" && <path d="M-56-54C-34-65 34-65 56-54M0-58V56" fill="none" stroke={TEAL} strokeWidth="28" strokeLinecap="round" />}
              <IudObject kind={device} strings={false} />
            </g>
          </g>
        )}
        {device === "ring" && (
          <g {...part("device")} fill="none">
            <ellipse cx="320" cy="446" rx="29" ry="15" stroke={active === "device" ? TEAL : "#A8978F"} strokeWidth="13" />
            <ellipse cx="320" cy="446" rx="29" ry="15" stroke="#FFFDF9" strokeWidth="9" />
          </g>
        )}

        <g aria-hidden="true" fontFamily="var(--font-inter), sans-serif" fontWeight="600" fontSize="19" textAnchor="middle">
          {structures.map((s, i) => {
            const ringAdjust = s.id === "device" && device === "ring";
            const [x, y] = ringAdjust ? [222, 456] : MARKERS[s.id];
            const [tx, ty] = ringAdjust ? [291, 446] : TARGETS[s.id];
            const on = active === s.id;
            return (
              <g key={s.id} onClick={() => toggle(s.id)} className="cursor-pointer">
                <path d={`M${x} ${y}L${tx} ${ty}`} stroke={TEAL} strokeWidth="2.5" />
                <circle cx={tx} cy={ty} r="4.5" fill={TEAL} stroke="#fff" strokeWidth="1.5" />
                <circle cx={x} cy={y} r="16" fill={on ? TEAL : "#fff"} stroke={TEAL} strokeWidth="2.5" />
                <text x={x} y={y + 6.5} fill={on ? "#fff" : TEAL}>
                  {i + 1}
                </text>
              </g>
            );
          })}
        </g>
      </svg>

      <ol className="space-y-1">
        {structures.map((s, i) => {
          const on = active === s.id;
          return (
            <li key={s.id}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(s.id)}
                className={`flex min-h-11 w-full items-start gap-3 rounded-control px-3 py-2 text-left transition-colors ${on ? "bg-selected" : "hover:bg-canvas"}`}
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border-[1.5px] border-action text-[13px] font-semibold ${on ? "bg-action text-white" : "bg-surface text-action"}`}
                >
                  {i + 1}
                </span>
                <span>
                  <span className="font-medium">{s.name}</span>
                  {s.definition && <span className="block text-[15px] leading-6 text-ink-soft">{s.definition}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
