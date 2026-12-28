"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { heroSeparation, MAX_ROTATION_DEG } from "@/lib/hero-motion";
import { IudObject, PillPackObject, RingObject } from "./art/objects";

type Pose = { left: string; top: string; width: string; r0: number; dr: number; dx: string; dy: string };

const pose = ({ left, top, width, r0, dr, dx, dy }: Pose) =>
  ({
    left,
    top,
    width,
    "--r0": `${r0}deg`,
    // Resting angle plus travel stays inside the rotation limit.
    "--dr": `${Math.max(-MAX_ROTATION_DEG - r0, Math.min(MAX_ROTATION_DEG - r0, dr))}deg`,
    "--dx": dx,
    "--dy": dy,
  }) as CSSProperties;

/** Objects drift apart as the page scrolls. Scrolling itself is untouched. */
export function HeroComposition() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    const paint = () => {
      frame = 0;
      const e = reduced.matches ? 0 : heroSeparation(window.scrollY, window.innerHeight);
      ref.current?.style.setProperty("--e", e.toFixed(4));
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(paint);
    };
    paint();
    window.addEventListener("scroll", onScroll, { passive: true });
    reduced.addEventListener("change", onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      reduced.removeEventListener("change", onScroll);
    };
  }, []);

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Illustration of a pill pack, a vaginal ring and a copper IUD"
      data-testid="hero-composition"
      className="relative mx-auto aspect-[10/6] w-full max-w-[21rem] sm:max-w-[26rem] md:aspect-[10/9] md:max-w-none"
    >
      <div className="absolute inset-x-[4%] inset-y-[6%] rounded-[45%] bg-selected md:inset-[8%]" />
      <svg viewBox="-70 -66 140 134" aria-hidden="true" className="hero-object" style={pose({ left: "33%", top: "0%", width: "40%", r0: -10, dr: 18, dx: "8%", dy: "-14%" })}>
        <RingObject />
      </svg>
      <svg viewBox="-80 -60 160 122" aria-hidden="true" className="hero-object" style={pose({ left: "3%", top: "38%", width: "51%", r0: -9, dr: -9, dx: "-22%", dy: "18%" })}>
        <PillPackObject kind="combined" />
      </svg>
      <svg viewBox="-70 -74 140 186" aria-hidden="true" className="hero-object" style={pose({ left: "57%", top: "18%", width: "41%", r0: 8, dr: 10, dx: "24%", dy: "12%" })}>
        <IudObject kind="copper" />
      </svg>
    </div>
  );
}
