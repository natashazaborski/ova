"use client";

import type { TargetId } from "@/lib/visual/registry";
import { useLit } from "./lit";

const TEAL = "#23685F";

export const TUBE = "M404 176C440 138 500 126 540 158C562 178 562 200 550 216";
export const FIMBRIAE = "M549 214C540 224 534 228 526 232M551 216C548 228 546 234 541 243M553 215C558 226 560 234 560 243";
export const BODY = "M320 134C378 132 426 156 430 196C432 242 374 288 362 340H278C266 288 208 242 210 196C214 156 262 132 320 134Z";
export const LINING = "M240 176C288 192 352 192 400 176C392 228 346 272 334 340H306C294 272 248 228 240 176Z";
export const CAVITY = "M262 198C300 208 340 208 378 198C367 234 334 266 324 340H316C306 266 273 234 262 198Z";
export const CAVITY_THIN = "M247 182C291 197 349 197 393 182C385 230 342 272 331 340H309C298 272 255 230 247 182Z";
export const CERVIX = "M278 338H362C360 356 364 374 360 392C354 410 332 412 320 412C308 412 286 410 280 392C276 374 280 356 278 338Z";
export const CANAL_WALL = "M270 372C262 420 268 470 272 520H368C372 470 378 420 370 372Z";

type Part = Extract<TargetId, "ovary" | "tube" | "uterus" | "lining" | "cervix" | "vagina">;

/**
 * Front-facing schematic cutaway in 640 × 640 units. A quiet copy sits
 * underneath; the chosen part is drawn again on top at full strength, so
 * dimming never makes overlapping tissue look see-through.
 */
export function Uterus({ active, thinLining = false }: { active: TargetId | null; thinLining?: boolean }) {
  const { lit, defs } = useLit();
  const mirrored = (node: React.ReactNode) => (
    <>
      {node}
      <g transform="translate(640 0) scale(-1 1)">{node}</g>
    </>
  );

  const parts: Record<Part, React.ReactNode> = {
    tube: mirrored(
      <g fill="none" strokeLinecap="round">
        <path d={FIMBRIAE} stroke="#CF8F8A" strokeWidth="8.5" />
        <path d={TUBE} stroke="#BE7F7A" strokeWidth="18" />
        <path d={TUBE} stroke="#DDA09A" strokeWidth="16" />
        <path d="M410 168C444 134 498 122 536 152" stroke="#F0C8C2" strokeWidth="4" opacity=".8" />
        <path d={FIMBRIAE} stroke="#DDA09A" strokeWidth="6.5" />
      </g>,
    ),
    ovary: mirrored(
      <g>
        <ellipse cx="508" cy="262" rx="38" ry="26" fill={lit("ovary")} stroke="#C99F86" transform="rotate(-10 508 262)" />
        <g fill="#FBEADD" opacity=".8">
          <circle cx="493" cy="258" r="6" />
          <circle cx="522" cy="271" r="5" />
          <circle cx="526" cy="253" r="4" />
        </g>
      </g>,
    ),
    uterus: <path d={BODY} fill={lit("muscle")} stroke="#AE6B6F" strokeLinejoin="round" />,
    lining: (
      <g>
        <path d={LINING} fill={lit("lining")} strokeLinejoin="round" />
        <g className="transition-opacity duration-500" style={{ opacity: thinLining ? 0 : 1 }}>
          <path d={CAVITY} fill={lit("cavity")} />
        </g>
        <g className="transition-opacity duration-500" style={{ opacity: thinLining ? 1 : 0 }}>
          <path d={CAVITY_THIN} fill={lit("cavity")} />
        </g>
      </g>
    ),
    cervix: (
      <g>
        <path d={CERVIX} fill={lit("cervix")} stroke="#A2626C" strokeLinejoin="round" />
        <path d="M320 338V411" stroke="#F3DEDC" strokeWidth="10" />
      </g>
    ),
    vagina: (
      <g>
        <path d={CANAL_WALL} fill={lit("canal")} stroke="#B97C82" />
        <path d="M288 384C284 430 288 474 291 520H349C352 474 356 430 352 384Z" fill="#F1D5D4" />
      </g>
    ),
  };

  const outlines: Partial<Record<Part, React.ReactNode>> = {
    tube: mirrored(<path d="M408 164C446 126 506 116 547 150C572 176 573 204 560 222" fill="none" />),
    ovary: mirrored(<ellipse cx="508" cy="262" rx="42" ry="30" fill="none" transform="rotate(-10 508 262)" />),
    uterus: <path d={BODY} fill="none" />,
    lining: <path d={LINING} fill="none" strokeLinejoin="round" />,
    cervix: <path d="M320 332V416" strokeWidth="17" strokeLinecap="round" />,
    vagina: <path d={CANAL_WALL} fill="none" />,
  };
  const order: Part[] = ["tube", "ovary", "vagina", "uterus", "cervix", "lining"];
  const [name, side] = active?.match(/^(ovary|tube)-(left|right)$/)?.slice(1) ?? [active, null];
  const known = order.includes(name as Part) ? (name as Part) : null;
  // The person's left is on the right of the page.
  const half = side && { x: side === "left" ? 320 : 0, y: 0, width: 320, height: 640 };

  return (
    <g>
      {defs}
      {half && (
        <clipPath id={lit("half").slice(5, -1)}>
          <rect {...half} />
        </clipPath>
      )}
      <g className="transition-opacity duration-500" style={{ opacity: known ? 0.42 : 1 }}>
        {parts.tube}
        {mirrored(<path d="M412 214C436 226 454 238 476 252" fill="none" stroke="#D9B6A4" strokeWidth="6" strokeLinecap="round" />)}
        {parts.ovary}
        {parts.vagina}
        {parts.uterus}
        {parts.cervix}
        {parts.lining}
      </g>
      {order.map((id) => (
        <g key={id} className="transition-opacity duration-300" style={{ opacity: known === id ? 1 : 0 }} clipPath={half && known === id ? lit("half") : undefined} data-highlight={known === id ? id : undefined}>
          <g stroke={TEAL} strokeWidth="5">
            {id === "cervix" ? outlines.cervix : null}
          </g>
          {id === "cervix" ? <path d="M320 336V413" stroke="#FBF0EF" strokeWidth="11" strokeLinecap="round" /> : parts[id]}
          {id !== "cervix" && (
            <g stroke={TEAL} strokeWidth="2.8">
              {outlines[id]}
            </g>
          )}
        </g>
      ))}
    </g>
  );
}
