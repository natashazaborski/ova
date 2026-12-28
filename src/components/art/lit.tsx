"use client";

import { useId } from "react";

/** Shared material colours. Light always falls from the upper left. */
const LINEAR: Record<string, { v?: boolean; stops: [number, string][] }> = {
  // White silicone: across a vertical part, and down a horizontal one.
  px: { stops: [[0, "#D6C8BD"], [0.16, "#F4EDE6"], [0.4, "#FFFFFF"], [0.72, "#EEE4DB"], [1, "#C9B8AC"]] },
  py: { v: true, stops: [[0, "#FFFFFF"], [0.45, "#F6EFE8"], [1, "#CDBDB1"]] },
  // Flat faces, such as a pill pack. Kept light so details stay visible.
  panel: { v: true, stops: [[0, "#FFFFFF"], [0.5, "#FBF7F3"], [1, "#EDE3DA"]] },
  copper: { stops: [[0, "#8A5029"], [0.2, "#C27C46"], [0.38, "#EDBB8E"], [0.6, "#C07843"], [1, "#74421F"]] },
  skin: { v: true, stops: [[0, "#F6E3D6"], [0.4, "#EBCBB7"], [1, "#D6AC94"]] },
  latex: { v: true, stops: [[0, "#FCF3E2"], [1, "#DDC298"]] },
  sheer: { stops: [[0, "#DCE4E0"], [0.25, "#FBFCFB"], [0.7, "#EDF1EE"], [1, "#C2CFC8"]] },
  liquid: { stops: [[0, "#B9CAD6"], [0.35, "#E6EEF3"], [1, "#A9BCC9"]] },
  muscle: { v: true, stops: [[0, "#E0A7A3"], [0.5, "#CD8888"], [1, "#B87377"]] },
  lining: { v: true, stops: [[0, "#B7636F"], [1, "#96495A"]] },
  cavity: { v: true, stops: [[0, "#F4DEDA"], [1, "#EBCBC9"]] },
  cervix: { v: true, stops: [[0, "#BE7680"], [1, "#CF8E95"]] },
  canal: { stops: [[0, "#C98990"], [0.2, "#DDA8AB"], [0.8, "#D69B9F"], [1, "#B97C82"]] },
  tube: { v: true, stops: [[0, "#EBBAB3"], [1, "#CF8F8A"]] },
};
const RADIAL: Record<string, [number, string, number?][]> = {
  rose: [[0, "#F6DADC"], [0.5, "#DBA6AD"], [1, "#B67883"]],
  white: [[0, "#FFFFFF"], [0.55, "#F5EEE8"], [1, "#CFC0B6"]],
  sage: [[0, "#DCE8E0"], [0.5, "#AEC4B7"], [1, "#7B9888"]],
  latexDome: [[0, "#FEF8EC"], [0.6, "#EFDDBB"], [1, "#CDB183"]],
  ovary: [[0, "#F6DFCE"], [0.6, "#E8C3AA"], [1, "#CBA088"]],
  shadow: [[0, "#35273E", 0.24], [0.6, "#35273E", 0.09], [1, "#35273E", 0]],
};

export type LitName = keyof typeof LINEAR | keyof typeof RADIAL;

/**
 * Gradients with IDs unique to this drawing. Next keeps hidden pages in the
 * DOM, and a gradient borrowed from a hidden drawing would not paint.
 */
export function useLit() {
  const uid = useId().replace(/[^\w-]/g, "");
  const lit = (name: string) => `url(#${uid}-${name})`;
  const defs = (
    <defs>
      {Object.entries(LINEAR).map(([name, { v, stops }]) => (
        <linearGradient key={name} id={`${uid}-${name}`} x1="0" y1="0" x2={v ? "0.15" : "1"} y2={v ? "1" : "0.05"}>
          {stops.map(([at, color]) => (
            <stop key={at} offset={at} stopColor={color} />
          ))}
        </linearGradient>
      ))}
      {Object.entries(RADIAL).map(([name, stops]) => (
        <radialGradient key={name} id={`${uid}-${name}`} {...(name === "shadow" ? {} : { cx: 0.36, cy: 0.3, r: 0.78 })}>
          {stops.map(([at, color, opacity]) => (
            <stop key={at} offset={at} stopColor={color} stopOpacity={opacity ?? 1} />
          ))}
        </radialGradient>
      ))}
      <linearGradient id={`${uid}-fade`} x1="0" x2="1">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset=".22" stopColor="#fff" />
        <stop offset=".78" stopColor="#fff" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <mask id={`${uid}-ends`} maskContentUnits="objectBoundingBox">
        <rect width="1" height="1" fill={`url(#${uid}-fade)`} />
      </mask>
    </defs>
  );
  return { lit, defs };
}
