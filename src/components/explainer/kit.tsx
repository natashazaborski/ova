"use client";

import { memo, type ReactNode } from "react";
import { camera, clamp01, cyclic, lerp, lin, route, scatter, seg, tweenPath, type CameraKey, type Pt, type Route } from "@/lib/explainer/motion";
import { BODY, CANAL_WALL, CAVITY, CAVITY_THIN, CERVIX, FIMBRIAE, LINING, TUBE } from "../art/uterus";

/** The drawing board for every scene. */
export const W = 800;
export const H = 600;

/** Names a paint or clip that belongs to this drawing only. */
export type Paint = { url: (name: string) => string; id: (name: string) => string };
export type Label = { text: string; x: number; y: number; show: number; /** May run to several lines, within half the picture. */ wrap?: boolean; /** Words on the drawing itself, without a white pill. */ plain?: boolean };
export type Frame = { art: ReactNode; labels: Label[] };
export type Scene = (t: number, paint: Paint) => Frame;

export const INK = { plum: "#35273E", teal: "#23685F", copper: "#B87543", progestin: "#17695C", lh: "#B4560B", soft: "#5E5865" };

/* ---------- Paints ---------- */

const LINEAR: Record<string, { to: [number, number]; stops: [number, string, number?][] }> = {
  skinTop: { to: [0.2, 1], stops: [[0, "#F8E6DA"], [1, "#EBCDB9"]] },
  epidermis: { to: [0, 1], stops: [[0, "#F6CDB2"], [1, "#EFA78C"]] },
  dermis: { to: [0.6, 1], stops: [[0, "#FCD9C5"], [1, "#F6BDA9"]] },
  fat: { to: [0, 1], stops: [[0, "#F7E7C9"], [1, "#EED6AC"]] },
  muscle: { to: [0.1, 1], stops: [[0, "#D58F8B"], [1, "#B86E70"]] },
  organ: { to: [0.15, 1], stops: [[0, "#E0A7A3"], [0.5, "#CD8888"], [1, "#B87377"]] },
  lining: { to: [0.1, 1], stops: [[0, "#BC6673"], [1, "#96495A"]] },
  cavity: { to: [0, 1], stops: [[0, "#F7E6E2"], [1, "#EFD5D2"]] },
  cervix: { to: [0, 1], stops: [[0, "#BE7680"], [1, "#CF8E95"]] },
  canal: { to: [1, 0], stops: [[0, "#C98990"], [0.2, "#DDA8AB"], [0.8, "#D69B9F"], [1, "#B97C82"]] },
  body: { to: [0.2, 1], stops: [[0, "#F0DDD0"], [1, "#E3C6B4"]] },
  liver: { to: [0.3, 1], stops: [[0, "#C98A7E"], [1, "#A2655D"]] },
  gut: { to: [0.2, 1], stops: [[0, "#EDC0B4"], [1, "#D39A90"]] },
  silicone: { to: [0.1, 1], stops: [[0, "#FFFFFF"], [0.45, "#F6EFE8"], [1, "#CDBDB1"]] },
  patch: { to: [0.2, 1], stops: [[0, "#FFF6E8"], [1, "#EFCDB0"]] },
  sheath: { to: [0, 1], stops: [[0, "#DCE9E4", 0.9], [0.5, "#F7FBF9", 0.65], [1, "#BFD3CA", 0.9]] },
  fluid: { to: [0, 1], stops: [[0, "#F2EFE4"], [1, "#DDD8C4"]] },
};
const RADIAL: Record<string, [number, string, number?][]> = {
  ovary: [[0, "#F8E4D5"], [0.6, "#EBC8B0"], [1, "#CDA18A"]],
  follicle: [[0, "#FFF7EE"], [0.55, "#F9DFCB"], [1, "#E5AF98"]],
  corpus: [[0, "#FBEBC0"], [0.6, "#EFD08C"], [1, "#D3A868"]],
  egg: [[0, "#FFFDF4"], [0.6, "#FBE9B8"], [1, "#E9C577"]],
  brain: [[0, "#F3D0CB"], [0.7, "#DFA8A6"], [1, "#C78A8D"]],
  depot: [[0, "#FFFFFF", 0.98], [0.5, "#EFE6F5", 0.9], [1, "#C9B4DA", 0.15]],
  glow: [[0, "#17695C", 0.34], [1, "#17695C", 0]],
  copperGlow: [[0, "#C9803F", 0.45], [1, "#C9803F", 0]],
  lhGlow: [[0, "#E08A2E", 0.5], [1, "#E08A2E", 0]],
  gland: [[0, "#E58A92"], [0.6, "#C8616F"], [1, "#A3475A"]],
  lens: [[0, "#FFFDFA"], [1, "#F5E7E2"]],
  shade: [[0, "#35273E", 0.2], [1, "#35273E", 0]],
  floor: [[0, "#FFFFFF", 0.95], [1, "#FFFFFF", 0]],
};

export const Paints = memo(function Paints({ paint }: { paint: Paint }) {
  return (
    <defs>
      {Object.entries(LINEAR).map(([name, { to, stops }]) => (
        <linearGradient key={name} id={paint.id(name)} x1="0" y1="0" x2={to[0]} y2={to[1]}>
          {stops.map(([at, color, opacity = 1]) => (
            <stop key={at} offset={at} stopColor={color} stopOpacity={opacity} />
          ))}
        </linearGradient>
      ))}
      {Object.entries(RADIAL).map(([name, stops]) => (
        <radialGradient key={name} id={paint.id(name)} cx={name === "egg" || name === "ovary" ? 0.38 : 0.5} cy={name === "egg" || name === "ovary" ? 0.34 : 0.5} r={name === "ovary" ? 0.75 : 0.5}>
          {stops.map(([at, color, opacity = 1]) => (
            <stop key={at} offset={at} stopColor={color} stopOpacity={opacity} />
          ))}
        </radialGradient>
      ))}
    </defs>
  );
});

/* ---------- Camera and lens ---------- */

export function Cam({ t, keys, children }: { t: number; keys: CameraKey[]; children: ReactNode }) {
  const c = camera(t, keys);
  return <g transform={`translate(${W / 2} ${H / 2}) scale(${c.z}) translate(${-c.x} ${-c.y})`}>{children}</g>;
}

/** Where a point in the world lands on the board. */
export function project(t: number, keys: CameraKey[], x: number, y: number) {
  const c = camera(t, keys);
  return { x: W / 2 + (x - c.x) * c.z, y: H / 2 + (y - c.y) * c.z };
}

/** Whether any of a stretch of the world is on screen. Nothing else is drawn. */
export function inView(t: number, keys: CameraKey[], from: number, to: number) {
  const c = camera(t, keys), half = W / 2 / c.z;
  return c.x + half > from && c.x - half < to;
}

export function At({ x = 0, y = 0, s = 1, r = 0, o = 1, children }: { x?: number; y?: number; s?: number; r?: number; o?: number; children: ReactNode }) {
  if (o <= 0.004) return null;
  return (
    <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`} opacity={o >= 1 ? undefined : o}>
      {children}
    </g>
  );
}

/** A labelled magnified view that grows out of the place it enlarges. */
export function Lens({ paint, name, from, to, k, children }: { paint: Paint; name: string; from: { x: number; y: number; r: number }; to: { x: number; y: number; r: number }; k: number; children: ReactNode }) {
  if (k <= 0.004) return null;
  const x = lerp(from.x, to.x, k), y = lerp(from.y, to.y, k), r = lerp(from.r, to.r, k);
  const far = Math.hypot(x - from.x, y - from.y), angle = Math.atan2(y - from.y, x - from.x);
  const lean = Math.acos(Math.max(-1, Math.min(1, (from.r - r) / Math.max(far, 0.01))));
  const edge = (side: number) => {
    const [c, n] = [Math.cos(angle + side * lean), Math.sin(angle + side * lean)];
    return `M${from.x + c * from.r} ${from.y + n * from.r}L${x + c * r} ${y + n * r}`;
  };
  return (
    <g opacity={Math.min(1, k * 5)}>
      <g stroke={INK.teal} strokeWidth="1.6" opacity={0.6 * k} fill="none">
        <circle cx={from.x} cy={from.y} r={from.r} />
        {far > r && <path d={edge(1) + edge(-1)} />}
      </g>
      <circle cx={x} cy={y + r * 0.05} r={r * 1.04} fill={INK.plum} opacity=".09" />
      <clipPath id={paint.id(`lens-${name}`)}>
        <circle cx={x} cy={y} r={r} />
      </clipPath>
      <circle cx={x} cy={y} r={r} fill={paint.url("lens")} />
      <g clipPath={paint.url(`lens-${name}`)}>
        <g transform={`translate(${x} ${y}) scale(${r / 200})`}>{children}</g>
      </g>
      <circle cx={x} cy={y} r={r} fill="none" stroke="#fff" strokeWidth="7" />
      <circle cx={x} cy={y} r={r + 3.5} fill="none" stroke={INK.teal} strokeWidth="1.6" opacity=".55" />
    </g>
  );
}

/* ---------- Signals. Shape and colour both carry the meaning. ---------- */

/** "hormone" comes from the method. "lh" comes from the body's own gland. */
export type SignalKind = "hormone" | "lh" | "copper";

export function Signal({ kind, x, y, s = 1, o = 1, r = 0 }: { kind: SignalKind; x: number; y: number; s?: number; o?: number; r?: number }) {
  if (o <= 0.02) return null;
  const at = `translate(${x} ${y}) rotate(${kind === "hormone" ? 0 : r}) scale(${s})`;
  if (kind === "hormone")
    return (
      <g transform={at} opacity={o}>
        <circle r="9" fill={INK.progestin} stroke="#fff" strokeWidth="1.4" />
        <circle cx="-3" cy="-3.2" r="2.1" fill="#CFEDE4" />
      </g>
    );
  if (kind === "copper")
    return (
      <g transform={at} opacity={o}>
        <path d="M0-8L6.5 0L0 8L-6.5 0Z" fill={INK.copper} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </g>
    );
  return (
    <g transform={at} opacity={o}>
      <path d="M-8-9.500L11 0L-8 9.500Z" fill={INK.lh} stroke="#fff" strokeWidth="2.200" strokeLinejoin="round" />
    </g>
  );
}

type FlowProps = { t: number; path: Route; kind: SignalKind | SignalKind[]; count: number; start: number; gap: number; travel: number; s?: number; spread?: number; turn?: boolean; o?: number; until?: number };

/** Signals leaving one by one and walking the same route. */
export function Flow({ t, path, kind, count, start, gap, travel, s = 1, spread = 0, turn, o = 1, until = 1 }: FlowProps) {
  return Array.from({ length: count }, (_, i) => {
    const u = lin(t, start + i * gap, start + i * gap + travel) * until;
    if (u <= 0 || (u >= until && until === 1)) return null;
    const p = path.at(u);
    const off = (scatter(i, 3) - 0.5) * spread, a = ((p.angle + 90) * Math.PI) / 180;
    // Fades over a short distance, not a share of the way, so nothing thins out mid-journey.
    const fade = Math.min(1, (u * path.length) / 16, until === 1 ? ((1 - u) * path.length) / 16 : 1);
    return <Signal key={i} kind={Array.isArray(kind) ? kind[i % kind.length] : kind} x={p.x + Math.cos(a) * off} y={p.y + Math.sin(a) * off} s={s} r={turn ? p.angle : 0} o={fade * o} />;
  });
}

/* ---------- Blood vessels ---------- */

export const Vessel = memo(function Vessel({ d, w = 46, cap = "round" }: { d: string; w?: number; cap?: "round" | "butt" }) {
  return (
    // Every layer ends at the same cut, so one vessel laid over another shows no line.
    <g fill="none" strokeLinecap={cap} strokeLinejoin="round">
      <path d={d} stroke="#A9506A" strokeWidth={w} />
      <path d={d} stroke="#CF7A89" strokeWidth={w * 0.9} />
      <path d={d} stroke="#F2A9A8" strokeWidth={w * 0.72} />
      <path d={d} stroke="#F7BDB9" strokeWidth={w * 0.32} opacity=".8" />
    </g>
  );
});

/** A vessel that widens along its way, so two sizes join without a step. */
export function taper(path: Route, from: number, to: number, start = 0): (share: number) => string {
  const points = Array.from({ length: 61 }, (_, i) => {
    const u = i / 60, p = path.at(u), a = ((p.angle + 90) * Math.PI) / 180;
    return { ...p, c: Math.cos(a), s: Math.sin(a), w: lerp(from, to, seg(u, start, 1)) / 2 };
  });
  const line = (side: number, share: number) => points.map((p) => `${(p.x + p.c * p.w * share * side).toFixed(1)} ${(p.y + p.s * p.w * share * side).toFixed(1)}`);
  return (share) => `M${line(1, share).join("L")}L${line(-1, share).reverse().join("L")}Z`;
}
export const TaperedVessel = memo(function TaperedVessel({ shape }: { shape: (share: number) => string }) {
  return (
    <g>
      <path d={shape(1)} fill="#A9506A" />
      <path d={shape(0.9)} fill="#CF7A89" />
      <path d={shape(0.72)} fill="#F2A9A8" />
      <path d={shape(0.32)} fill="#F7BDB9" opacity=".8" />
    </g>
  );
});

/** Red cells drifting along, so blood reads as moving. */
export function Cells({ t, path, count, seconds = 7, size = 1, spread = 16, o = 0.75 }: { t: number; path: Route; count: number; seconds?: number; size?: number; spread?: number; o?: number }) {
  return (
    <g opacity={o}>
      {Array.from({ length: count }, (_, i) => {
        const u = cyclic((i + scatter(i) * 0.6) / count + t / seconds);
        const p = path.at(u), a = ((p.angle + 90) * Math.PI) / 180, off = (scatter(i, 7) - 0.5) * spread;
        return (
          <g key={i} transform={`translate(${p.x + Math.cos(a) * off} ${p.y + Math.sin(a) * off}) rotate(${p.angle + scatter(i, 2) * 70}) scale(${size})`} opacity={Math.min(1, (u * path.length) / 18, ((1 - u) * path.length) / 18)}>
            <ellipse rx="8.5" ry="5.5" fill="#C4606A" />
            <ellipse rx="4" ry="2.2" fill="#D98A8C" />
          </g>
        );
      })}
    </g>
  );
}

/* ---------- Egg, sperm, ovary ---------- */

export function Egg({ x, y, s = 1, o = 1, paint }: { x: number; y: number; s?: number; o?: number; paint: Paint }) {
  if (o <= 0.01) return null;
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={o}>
      <g fill="#F6D9A6" opacity=".9">
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return <circle key={i} cx={Math.cos(a) * 14.5} cy={Math.sin(a) * 14.5} r="4.6" />;
        })}
      </g>
      <circle r="12.5" fill={paint.url("egg")} stroke="#D9AE5C" strokeWidth="1.3" />
      <circle cx="2" cy="1.5" r="3.8" fill="#E2AC55" opacity=".75" />
    </g>
  );
}

/** `vigour` runs from 1, swimming, to 0, still. The tail is drawn from time. */
export function Sperm({ x, y, angle = -90, t, i = 0, vigour = 1, s = 1, o = 1 }: { x: number; y: number; angle?: number; t: number; i?: number; vigour?: number; s?: number; o?: number }) {
  if (o <= 0.02) return null;
  const phase = t * lerp(1.5, 13, vigour) + i * 1.7, swing = lerp(1.2, 5.5, vigour);
  let tail = "M-7 0";
  for (let n = 1; n <= 9; n++) tail += `L${-7 - n * 4.4} ${Math.round(Math.sin(phase - n * 0.75) * swing * (n / 6) * 100) / 100}`;
  return (
    <g transform={`translate(${x} ${y}) rotate(${angle + Math.sin(phase * 0.5) * 5 * vigour}) scale(${s})`} opacity={o}>
      <path d={tail} fill="none" stroke={INK.plum} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" opacity=".8" />
      <path d="M9.5 0C9.5 4-1 5.8-7 2.6C-8.5 1.2-8.5-1.2-7-2.6C-1-5.8 9.5-4 9.5 0Z" fill="#7C6A89" stroke={INK.plum} strokeWidth="1.1" />
      <path d="M7 0C6 2.4 1 3 0 0C1-3 6-2.4 7 0Z" fill="#B7A8C2" />
    </g>
  );
}

const OVARY_SHAPE = "M-152 14C-160-46-96-104-16-108C74-112 150-74 156-8C160 56 86 104 0 106C-82 108-144 72-152 14Z";
const RESTING: [number, number, number][] = [[-96, -28, 15], [-70, 44, 19], [-18, 66, 13], [-112, 26, 10], [-30, -62, 12], [34, 74, 10], [-58, -4, 9]];

export type OvaryState = {
  /** Growth of the one leading follicle, 0 to 1. */
  growth: number;
  /** Smaller follicles that start and then fall back. */
  others?: number;
  /** 0 inside, 1 out and at the tube. */
  release?: number;
  /** The emptied follicle turning into the corpus luteum, then fading. */
  corpus?: number;
  held?: number;
};

const EGG_PATH = route([[62, -26], [104, -74], [150, -120], [196, -128]]);

/** A cut-open ovary about 310 units wide, with the tube's opening beside it. */
export function Ovary({ paint, t, state, tube = true }: { paint: Paint; t: number; state: OvaryState; tube?: boolean }) {
  const { growth, others = 0, release = 0, corpus = 0, held = 0 } = state;
  const out = clamp01(release * 1.15);
  const size = lerp(16, 60, growth) * (1 - 0.62 * Math.min(1, release * 3)) ;
  const cx = lerp(48, 62, growth), cy = lerp(-14, -28, growth);
  const e = EGG_PATH.at(out);
  const breathe = 1 + Math.sin(t * 1.6) * 0.006;
  const eggX = release > 0 ? e.x : cx - size * 0.3, eggY = release > 0 ? e.y : cy + size * 0.32;
  return (
    <g>
      {tube && (
        <g fill="none" strokeLinecap="round">
          <g stroke="#C98983" strokeWidth="17">
            <path d="M194-150C188-134 176-124 166-122M204-146C202-128 192-112 180-104M218-142C220-124 214-108 204-96" />
          </g>
          <path d="M210-164C236-194 282-208 340-206" stroke="#C98983" strokeWidth="66" />
          <path d="M210-164C236-194 282-208 340-206" stroke="#E3ADA6" strokeWidth="56" />
          <path d="M206-160C236-192 282-206 340-204" stroke="#F3D3CD" strokeWidth="24" />
          <g stroke="#E3ADA6" strokeWidth="12">
            <path d="M194-150C188-134 176-124 166-122M204-146C202-128 192-112 180-104M218-142C220-124 214-108 204-96" />
          </g>
        </g>
      )}
      <ellipse cx="4" cy="112" rx="130" ry="14" fill={paint.url("shade")} />
      <g transform={`scale(${breathe})`}>
        <path d={OVARY_SHAPE} fill={paint.url("ovary")} stroke="#C99F86" strokeWidth="2.5" />
        <path d="M-128 16C-134-34-82-82-14-86C62-90 126-60 132-8C136 42 72 82 0 84C-68 86-122 62-128 16Z" fill="#F9E8DC" opacity=".55" />
        {RESTING.map(([x, y, r], i) => {
          const k = r * (1 + others * (0.55 + 0.5 * scatter(i)));
          return (
            <g key={i}>
              <circle cx={x} cy={y} r={k} fill={paint.url("follicle")} stroke="#DDAA92" strokeWidth="1.6" />
              <circle cx={x} cy={y} r={r * 0.34} fill="#EFC983" />
            </g>
          );
        })}
        {held > 0.02 && <circle cx={cx} cy={cy} r={size + 9 + Math.sin(t * 2.4) * 1.5} fill="none" stroke={INK.progestin} strokeWidth="3" strokeDasharray="5 7" opacity={held * 0.8} />}
        <g opacity={1 - corpus}>
          <circle cx={cx} cy={cy} r={size + 6} fill="#EBB8A2" />
          <circle cx={cx} cy={cy} r={size} fill={paint.url("follicle")} stroke="#D79A84" strokeWidth="2" />
          <path d={`M${cx - size * 0.75} ${cy - size * 0.35}A${size * 0.85} ${size * 0.85} 0 0 1 ${cx + size * 0.1} ${cy - size * 0.82}`} fill="none" stroke="#fff" strokeWidth={size * 0.09} strokeLinecap="round" opacity=".8" />
        </g>
        {corpus > 0.01 && (
          <g opacity={corpus}>
            <path d={`M${cx - 40} ${cy + 4}C${cx - 42} ${cy - 24} ${cx - 14} ${cy - 40} ${cx + 8} ${cy - 34}C${cx + 34} ${cy - 30} ${cx + 44} ${cy - 6} ${cx + 38} ${cy + 16}C${cx + 30} ${cy + 38} ${cx - 34} ${cy + 36} ${cx - 40} ${cy + 4}Z`} fill={paint.url("corpus")} stroke="#C39A5C" strokeWidth="2" />
            <path d={`M${cx - 16} ${cy + 4}C${cx - 8} ${cy - 10} ${cx + 12} ${cy - 10} ${cx + 16} ${cy + 4}C${cx + 6} ${cy + 14} ${cx - 8} ${cy + 14} ${cx - 16} ${cy + 4}Z`} fill="#F9EBC3" />
          </g>
        )}
      </g>
      <Egg paint={paint} x={eggX} y={eggY} s={lerp(0.5, 1, growth)} o={release >= 1 ? 0 : 1 - lin(release, 0.92, 1)} />
    </g>
  );
}

/* ---------- The gland and the ovary, joined by one blood vessel ---------- */

/** Everything in this picture is placed from these points, so paths start and end on real shapes. */
export const AXIS = {
  inset: { x: 236, y: 156, r: 140 },
  gland: { x: 236, y: 184, rx: 36, ry: 21 },
  ovary: { x: 584, y: 424, s: 0.8 },
};
/** Half the drawn ovary's width, so the vessel ends at its edge. */
const OVARY_EDGE = AXIS.ovary.x - 150 * AXIS.ovary.s;
const PAST_GLAND: Pt[] = [[290, 246], [340, 312], [388, 382], [OVARY_EDGE - 26, 418], [OVARY_EDGE + 20, 424]];
/** One tube: in from the method, past the gland, on to the ovary. */
export const BLOOD = route([[-60, 470], [54, 464], [122, 414], [158, 318], [186, 250], [236, 226], ...PAST_GLAND]);
/** LH leaves the gland, steps into the same vessel and rides it to the ovary. */
export const LH_ROUTE = route([[AXIS.gland.x, AXIS.gland.y + 4], [AXIS.gland.x + 6, 216], [262, 230], ...PAST_GLAND]);

const GlandInset = memo(function GlandInset({ paint }: { paint: Paint }) {
  const { inset, gland } = AXIS;
  return (
    <g>
      <circle cx={inset.x} cy={inset.y + 6} r={inset.r + 2} fill={INK.plum} opacity=".08" />
      <clipPath id={paint.id("inset")}>
        <circle cx={inset.x} cy={inset.y} r={inset.r} />
      </clipPath>
      <circle cx={inset.x} cy={inset.y} r={inset.r} fill={paint.url("lens")} />
      <g clipPath={paint.url("inset")}>
        {/* The underside of the brain. No head and no face, so nothing can seem to leave a mouth. */}
        <path d="M80 0H392V92C376 118 340 124 312 116C292 126 268 130 250 122L236 134L222 122C204 130 178 126 160 116C130 124 98 116 80 92Z" fill={paint.url("brain")} stroke="#BC8084" strokeWidth="2.5" strokeLinejoin="round" />
        <g fill="none" stroke="#C48A8C" strokeWidth="3" strokeLinecap="round" opacity=".7">
          <path d="M108 88C120 66 146 78 150 54M168 104C176 82 204 92 206 66M264 104C262 82 292 88 292 62M322 104C324 82 352 88 356 60M212 44C228 58 250 48 262 58M112 44C128 54 144 44 156 32M312 40C328 50 344 42 356 30" />
        </g>
        <path d={`M${gland.x} 126V${gland.y - 10}`} stroke="#B9727B" strokeWidth="11" strokeLinecap="round" />
      </g>
      <circle cx={inset.x} cy={inset.y} r={inset.r} fill="none" stroke="#fff" strokeWidth="6" />
      <circle cx={inset.x} cy={inset.y} r={inset.r + 3.5} fill="none" stroke={INK.teal} strokeWidth="1.6" opacity=".5" />
    </g>
  );
});

const Gland = memo(function Gland({ paint }: { paint: Paint }) {
  const { x, y, rx, ry } = AXIS.gland;
  return (
    <g>
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={paint.url("gland")} stroke="#fff" strokeWidth="3" />
      <path d={`M${x - rx * 0.55} ${y - ry * 0.35}Q${x} ${y - ry * 0.85} ${x + rx * 0.4} ${y - ry * 0.45}`} fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".55" />
      {/* Leads to the gland's own label, clear of the brain above it. */}
      <path d={`M${x + rx - 4} ${y - 6}L${x + 158} 156`} stroke={INK.plum} strokeWidth="1.800" fill="none" />
    </g>
  );
});

export type AxisState = {
  /** Method hormones: when they start to come in, or null for none. */
  arrive: number | null;
  /** How much LH the gland sends at a moment, 0 to 1. Null leaves LH out of the picture. */
  lh: ((time: number) => number) | null;
  ovary: OvaryState;
  ovaryShown?: number;
};

const LH_TRAVEL = 2.6;

export function GlandAndOvary({ paint, t, state }: { paint: Paint; t: number; state: AxisState }) {
  const { arrive, lh, ovary, ovaryShown = 1 } = state;
  return (
    <g>
      <GlandInset paint={paint} />
      {lh && <circle cx={AXIS.gland.x} cy={AXIS.gland.y} r="66" fill={paint.url("lhGlow")} opacity={lh(t) ** 1.5} />}
      <Vessel d={BLOOD.d} w={46} cap="butt" />
      <Gland paint={paint} />
      <Cells t={t} path={BLOOD} count={18} spread={18} size={0.9} seconds={9} o={0.5} />
      {arrive !== null && Array.from({ length: 11 }, (_, i) => {
        // A steady line of them, passing the gland and going on to the ovary.
        const u = cyclic((t - arrive) / 6 - i / 11);
        if (t - arrive < u * 6 - 0.01) return null;
        const p = BLOOD.at(u), a = ((p.angle + 90) * Math.PI) / 180, off = (scatter(i, 3) - 0.5) * 16;
        return <Signal key={i} kind="hormone" x={p.x + Math.cos(a) * off} y={p.y + Math.sin(a) * off} s={0.85} o={Math.min(1, ((1 - u) * BLOOD.length) / 30)} />;
      })}
      {lh && Array.from({ length: 16 }, (_, i) => {
        const u = cyclic(i / 16 + t / LH_TRAVEL), left = t - u * LH_TRAVEL;
        // Each marker exists only if the gland was sending enough when it left.
        const strength = clamp01((lh(left) - (0.08 + ((i * 7) % 16) / 16)) * 8);
        const p = LH_ROUTE.at(u), a = ((p.angle + 90) * Math.PI) / 180, off = u < 0.12 ? 0 : (scatter(i, 5) - 0.5) * 14;
        return <Signal key={`lh${i}`} kind="lh" x={p.x + Math.cos(a) * off} y={p.y + Math.sin(a) * off} r={p.angle} s={0.95} o={strength * Math.min(1, u * 14, (1 - u) * 12)} />;
      })}
      <At x={AXIS.ovary.x} y={AXIS.ovary.y} s={AXIS.ovary.s} o={ovaryShown}>
        <Ovary paint={paint} t={t} state={ovary} />
      </At>
    </g>
  );
}

/** A line with a quick rise, or without one. No numbers: it is a pattern, not a measurement. */
export function LhLine({ level, from, to, t, ghost }: { level: (time: number) => number; from: number; to: number; t: number; ghost?: (time: number) => number }) {
  const x0 = 570, x1 = 766, y0 = 190, high = 96;
  const draw = (f: (time: number) => number, end: number) => {
    let d = "";
    for (let i = 0; i <= 60; i++) {
      const at = lerp(from, to, i / 60);
      if (at > end && i > 0) break;
      d += `${i ? "L" : "M"}${(x0 + 14 + ((x1 - x0 - 28) * i) / 60).toFixed(1)} ${(y0 - 14 - f(at) * high).toFixed(1)}`;
    }
    return d;
  };
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x={x0 - 8} y={52} width={x1 - x0 + 16} height={y0 - 38} rx="16" fill="#fff" opacity=".86" />
      <path d={`M${x0 + 8} ${y0 - 4}H${x1 - 8}`} stroke="#B9B0BB" strokeWidth="2" />
      {ghost && <path d={draw(ghost, to)} stroke={INK.lh} strokeWidth="2.500" strokeDasharray="1 8" opacity=".6" />}
      <path d={draw(level, t)} stroke={INK.lh} strokeWidth="5" />
    </g>
  );
}

/* ---------- Uterus, seen from the front (640-unit drawing) ---------- */

export function Uterus({ paint, lining = 0, tubes = 1, ovaries = true, egg, o = 1 }: { paint: Paint; /** 0 usual, 1 thin */ lining?: number; /** 1 whole, 0 only a dotted line where they were */ tubes?: number; ovaries?: boolean; egg?: ReactNode; o?: number }) {
  return (
    <g opacity={o}>
      <UterusBack paint={paint} tubes={tubes} ovaries={ovaries} />
      <path d={LINING} fill={paint.url("lining")} />
      <path d={tweenPath(CAVITY, CAVITY_THIN, lining)} fill={paint.url("cavity")} />
      {egg}
    </g>
  );
}

const Mirror = ({ children }: { children: ReactNode }) => (
  <>
    {children}
    <g transform="translate(640 0) scale(-1 1)">{children}</g>
  </>
);

const UterusBack = memo(function UterusBack({ paint, tubes, ovaries }: { paint: Paint; tubes: number; ovaries: boolean }) {
  return (
    <g>
      {tubes > 0 && (
        <Mirror>
          <g fill="none" strokeLinecap="round" opacity={tubes < 1 ? tubes : undefined}>
            <path d={FIMBRIAE} stroke="#CF8F8A" strokeWidth="8.5" />
            <path d={TUBE} stroke="#BE7F7A" strokeWidth="21" />
            <path d={TUBE} stroke="#E3ADA6" strokeWidth="18" />
            <path d={TUBE} stroke="#F6DEDA" strokeWidth="8" />
            <path d={FIMBRIAE} stroke="#DDA09A" strokeWidth="6.5" />
          </g>
        </Mirror>
      )}
      {tubes < 1 && (
        <Mirror>
          <path opacity={1 - tubes} d={TUBE} fill="none" stroke="#C98983" strokeWidth="2" strokeDasharray="4 7" strokeLinecap="round" />
        </Mirror>
      )}
      {ovaries && (
        <Mirror>
          <path d="M412 214C436 226 454 238 476 252" fill="none" stroke="#D9B6A4" strokeWidth="6" strokeLinecap="round" />
          <ellipse cx="508" cy="262" rx="38" ry="26" fill={paint.url("ovary")} stroke="#C99F86" transform="rotate(-10 508 262)" />
          <g fill="#FBEADD" stroke="#E2B7A0" strokeWidth=".8">
            <circle cx="490" cy="259" r="6.5" />
            <circle cx="508" cy="272" r="5" />
            <circle cx="500" cy="250" r="3.5" />
          </g>
        </Mirror>
      )}
      <path d={CANAL_WALL} fill={paint.url("canal")} stroke="#B97C82" />
      <path d="M288 384C284 430 288 474 291 520H349C352 474 356 430 352 384Z" fill="#F1D5D4" />
      <path d={BODY} fill={paint.url("organ")} stroke="#AE6B6F" />
      <path d={CERVIX} fill={paint.url("cervix")} stroke="#A2626C" />
      <path d="M320 338V411" stroke="#F3DEDC" strokeWidth="10" />
    </g>
  );
});

/* ---------- Cervical mucus, enlarged. Drawn 400 wide around 0,0 ---------- */

const CANAL_LEFT = "M-210-210H-96C-120-168-84-140-104-104C-126-70-86-46-104-8C-122 30-86 58-104 96C-120 132-88 160-98 210H-210Z";

const strands = Array.from({ length: 11 }, (_, i) => ({ x: -86 + i * 17.2, a: scatter(i, 1), b: scatter(i, 5) }));
const threads = Array.from({ length: 17 }, (_, i) => ({ y: -196 + i * 24.5, a: scatter(i, 9), b: scatter(i, 11) }));

/**
 * Open, aligned strands that turn into a dense mesh between two moments.
 * Sperm only ever move forward. Those already past carry on; the rest slow
 * to a stop where the mucus has thickened around them.
 */
export function Mucus({ t, thickens, sperm = 12, from = 0, paint }: { t: number; thickens: [number, number]; sperm?: number; from?: number; paint: Paint }) {
  const [a0, b0] = thickens;
  const thick = seg(t, a0, b0);
  // Distance swum is speed added up over time, as speed falls with thickness.
  const swum = (time: number) => {
    const x = lin(time, a0, b0);
    const slowed = (b0 - a0) * (x ** 6 - 3 * x ** 5 + 2.5 * x ** 4) + Math.max(0, time - b0);
    return time - 0.985 * slowed;
  };
  const line = (x: number, a: number, b: number) => {
    const swing = lerp(4, 22, thick), drift = Math.sin(t * 0.9 + a * 9) * 2.5;
    let d = "";
    for (let n = 0; n <= 10; n++) {
      const y = -210 + n * 42;
      d += `${n ? "L" : "M"}${Math.round((x + drift + Math.sin(n * (0.7 + thick * 1.1) + a * 7) * swing * (0.5 + b)) * 10) / 10} ${y}`;
    }
    return d;
  };
  return (
    <g>
      <rect x="-210" y="-210" width="420" height="420" fill="#FBF3EE" />
      <rect x="-112" y="-210" width="224" height="420" fill="#DDE7E0" opacity={0.3 + thick * 0.55} />
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {strands.map(({ x, a, b }, i) => (
          <path key={i} d={line(x, a, b)} stroke="#8FAFA0" strokeWidth={lerp(1.6, 4.2, thick)} opacity={lerp(0.45, 0.8, thick)} />
        ))}
        {threads.map(({ y, a, b }, i) => {
          const k = clamp01(thick * 1.6 - a * 0.6);
          if (k <= 0) return null;
          const half = 104 * k, tilt = (b - 0.5) * 46;
          return <path key={i} d={`M${-half} ${y - tilt}C${-half / 3} ${y + 22 - b * 40} ${half / 3} ${y - 24 + a * 44} ${half} ${y + tilt}`} stroke="#7FA392" strokeWidth={lerp(1, 4, k)} opacity={0.75 * k} />;
        })}
      </g>
      {Array.from({ length: sperm }, (_, i) => {
        const lane = -70 + scatter(i, 13) * 140, began = from + i * 0.36;
        if (t < began) return null;
        const y = 236 - (swum(t) - swum(began)) * lerp(150, 118, scatter(i, 4));
        if (y < -236) return null;
        const x = lane * (y < 120 && y > -60 ? 0.92 : 1) + Math.sin(t * 2 + i) * lerp(6, 1.5, thick);
        return <Sperm key={i} x={x} y={y} t={t} i={i} angle={-90 + Math.sin(t * 1.4 + i * 2) * lerp(9, 17, thick)} vigour={lerp(1, 0.22, thick)} s={0.95} />;
      })}
      <path d={CANAL_LEFT} fill={paint.url("cervix")} stroke="#A2626C" strokeWidth="2.5" />
      <g transform="scale(-1 1)">
        <path d={CANAL_LEFT} fill={paint.url("cervix")} stroke="#A2626C" strokeWidth="2.5" />
      </g>
    </g>
  );
}

/* ---------- Skin in section ---------- */

/** Where the gland-and-ovary picture sits, further along the same vessel. */
export const NEXT = 1040;
/** Where the local vessel meets that picture. Drawn past it, so no gap shows. */
export const JOIN: Pt = [NEXT - 60, 470];
const PAST: Pt = [NEXT - 44, 469.5];
export const SKIN_VESSEL = route([[-60, 486], [120, 478], [300, 488], [480, 478], [640, 482], [860, 470], JOIN, PAST]);
export const pastJoin = (points: Pt[]) => route([...points, PAST]);

/** Fades tissue out at both sides, so it never ends in a hard edge. */
export function Fade({ paint, name, from = -30, to = 830, children }: { paint: Paint; name: string; from?: number; to?: number; children: ReactNode }) {
  return (
    <g>
      <linearGradient id={paint.id(`${name}-fade`)} gradientUnits="userSpaceOnUse" x1={from} x2={to} y1="0" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity="0" />
        <stop offset=".1" stopColor="#fff" />
        <stop offset=".9" stopColor="#fff" />
        <stop offset="1" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <mask id={paint.id(`${name}-mask`)} maskUnits="userSpaceOnUse" x={from - 50} y="-200" width={to - from + 100} height="1100">
        <rect x={from} y="-200" width={to - from} height="1100" fill={paint.url(`${name}-fade`)} />
      </mask>
      <g mask={paint.url(`${name}-mask`)}>{children}</g>
    </g>
  );
}

/** Skin cut open and seen from the side: surface, outer layer, inner layer. */
export const SURFACE = 190;
export const Skin = memo(function Skin({ paint }: { paint: Paint }) {
  const y = SURFACE;
  let wave = `M-60 ${y + 74}`;
  for (let x = -60; x < 900; x += 176) wave += `C${x + 34} ${y + 98} ${x + 54} ${y + 98} ${x + 88} ${y + 74}S${x + 142} ${y + 50} ${x + 176} ${y + 74}`;
  return (
    <Fade paint={paint} name="skin">
      <rect x="-60" y={y} width="960" height="900" fill={paint.url("dermis")} />
      <path d={`${wave}V${y}H-60Z`} fill={paint.url("epidermis")} />
      <path d={wave} fill="none" stroke="#E98F73" strokeWidth="3" opacity=".8" />
      <rect x="-60" y={y} width="960" height="13" fill="#FFF0DC" />
      <path d={`M-60 ${y}H900`} stroke="#DFA883" strokeWidth="2" />
      <path d={`M-40 ${y + 36}H900`} stroke="#EC9A7C" strokeWidth="8" strokeLinecap="round" strokeDasharray="44 28" opacity=".38" />
      <g stroke="#EDA48E" strokeWidth="2.500" fill="none" opacity=".4" strokeLinecap="round">
        {Array.from({ length: 16 }, (_, i) => {
          const x = scatter(i, 2) * 780, at = y + 128 + scatter(i, 6) * 240;
          return <path key={i} d={`M${x} ${at}c14-8 26 6 42-3`} />;
        })}
      </g>
    </Fade>
  );
});
