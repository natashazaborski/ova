"use client";

import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { heroSeparation, MAX_ROTATION_DEG } from "@/lib/hero-motion";
import { useLit } from "./art/lit";
import { IudObject, PillPackObject, RingObject } from "./art/objects";

export type HeroObject = "ring" | "pack" | "iud";

type Piece = {
  id: HeroObject;
  /** Settled place, as a share of the frame. All share one baseline. */
  left: number;
  width: number;
  viewBox: string;
  /** How far from settled the object starts: % of its own width, degrees. */
  from: { dx: string; dy: string; r: number };
  /** Half-width of the shadow, as a share of the piece. */
  shadow: number;
  shape: ReactNode;
};

const PIECES: Piece[] = [
  {
    id: "ring",
    left: 35.5,
    width: 31,
    viewBox: "-75 -75 150 146",
    from: { dx: "2%", dy: "-34%", r: -12 },
    shadow: 36,
    shape: <RingObject />,
  },
  {
    id: "pack",
    left: 0,
    width: 34,
    viewBox: "-85 -62 170 122",
    from: { dx: "32%", dy: "-6%", r: -10 },
    shadow: 46,
    shape: <PillPackObject kind="combined" />,
  },
  {
    id: "iud",
    left: 68,
    width: 32,
    viewBox: "-72 -72 144 182",
    from: { dx: "-27%", dy: "-4%", r: 8 },
    shadow: 32,
    shape: <IudObject kind="copper" />,
  },
];

const GROW: Record<HeroObject, number> = { ring: 1.28, pack: 1.55, iud: 1.32 };

const place = ({ id, left, width, from }: Piece) =>
  ({
    left: `${left}%`,
    width: `${width}%`,
    "--dx": from.dx,
    "--dy": from.dy,
    "--r": `${Math.max(-MAX_ROTATION_DEG, Math.min(MAX_ROTATION_DEG, from.r))}deg`,
    "--grow": GROW[id],
  }) as CSSProperties;

/**
 * The objects begin gathered and line up along one baseline as the page
 * scrolls. Scrolling is only read, never changed. `lit` lets the goal picker
 * point at the objects that match a choice.
 */
export function HeroComposition({ lit = null }: { lit?: HeroObject[] | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const { lit: paint, defs } = useLit();

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const update = () => {
      frame = 0;
      const e = reduced.matches ? 0 : heroSeparation(window.scrollY, window.innerHeight);
      ref.current?.style.setProperty("--e", e.toFixed(4));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    reduced.addEventListener("change", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      reduced.removeEventListener("change", onScroll);
    };
  }, []);

  return (
    <div ref={ref} role="img" aria-label="Illustration of a pill pack, a vaginal ring and a copper IUD" data-testid="hero-composition" className="relative aspect-[10/7] w-full">
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        {defs}
      </svg>
      {PIECES.map((piece) => (
        <svg key={piece.id} viewBox="-50 -5 100 10" aria-hidden="true" className="hero-shadow" style={{ ...place(piece), bottom: "1%" }}>
          <ellipse rx={piece.shadow} ry="4.5" fill={paint("shadow")} />
        </svg>
      ))}
      {PIECES.map((piece) => (
        <div key={piece.id} className="hero-object" data-role={lit ? (lit.includes(piece.id) ? "lit" : "quiet") : undefined} style={{ ...place(piece), bottom: "7%" }}>
          <svg viewBox={piece.viewBox} aria-hidden="true" className="block w-full overflow-visible">
            {piece.shape}
          </svg>
        </div>
      ))}
    </div>
  );
}
