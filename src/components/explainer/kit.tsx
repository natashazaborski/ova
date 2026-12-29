"use client";

import { memo, type ReactNode } from "react";
import { camera, clamp01, cyclic, lerp, lin, route, scatter, seg, tweenPath, type CameraKey, type Pt, type Route } from "@/lib/explainer/motion";
import { BODY, CANAL_WALL, CAVITY, CAVITY_THIN, CERVIX, FIMBRIAE, LINING, TUBE } from "../art/uterus";

/** The drawing board for every scene. */
export const W = 800;
export const H = 600;

/** Names a paint or clip that belongs to this drawing only. */
export type Paint = { url: (name: string) => string; id: (name: string) => string };
export type Label = { text: string; x: number; y: number; show: number };
export type Frame = { art: ReactNode; labels: Label[] };
export type Scene = (t: number, paint: Paint) => Frame;

export const INK = { plum: "#35273E", teal: "#23685F", copper: "#B87543", progestin: "#6D4C86", estrogen: "#C9627A", soft: "#5E5865" };

/* ---------- Paints ---------- */

const LINEAR: Record<string, { to: [number, number]; stops: [number, string, number?][] }> = {
  skinTop: { to: [0.2, 1], stops: [[0, "#F8E6DA"], [1, "#EBCDB9"]] },
  epidermis: { to: [0, 1], stops: [[0, "#EFCFBB"], [1, "#E2B49C"]] },
  dermis: { to: [0, 1], stops: [[0, "#F4DAD0"], [1, "#EBC3B8"]] },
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
  patch: { to: [0.3, 1], stops: [[0, "#FFF6EC"], [1, "#E8CDB6"]] },
  sheath: { to: [0, 1], stops: [[0, "#DCE9E4", 0.9], [0.5, "#F7FBF9", 0.65], [1, "#BFD3CA", 0.9]] },
  /** Lets a cut block of tissue fade out instead of ending in a straight edge. */
  edge: { to: [1, 0], stops: [[0, "#F8F2EC", 0], [1, "#F8F2EC", 1]] },
  fluid: { to: [0, 1], stops: [[0, "#F2EFE4"], [1, "#DDD8C4"]] },
};
const RADIAL: Record<string, [number, string, number?][]> = {
  ovary: [[0, "#F8E4D5"], [0.6, "#EBC8B0"], [1, "#CDA18A"]],
  follicle: [[0, "#FFF7EE"], [0.55, "#F9DFCB"], [1, "#E5AF98"]],
  corpus: [[0, "#FBEBC0"], [0.6, "#EFD08C"], [1, "#D3A868"]],
  egg: [[0, "#FFFDF4"], [0.6, "#FBE9B8"], [1, "#E9C577"]],
  brain: [[0, "#F3D0CB"], [0.7, "#DFA8A6"], [1, "#C78A8D"]],
  depot: [[0, "#FFFFFF", 0.98], [0.5, "#EFE6F5", 0.9], [1, "#C9B4DA", 0.15]],
  glow: [[0, "#6D4C86", 0.42], [1, "#6D4C86", 0]],
  copperGlow: [[0, "#C9803F", 0.45], [1, "#C9803F", 0]],
  tealGlow: [[0, "#23685F", 0.35], [1, "#23685F", 0]],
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

export type SignalKind = "progestin" | "estrogen" | "lh" | "copper";

export function Signal({ kind, x, y, s = 1, o = 1, r = 0 }: { kind: SignalKind; x: number; y: number; s?: number; o?: number; r?: number }) {
  if (o <= 0.02) return null;
  const at = `translate(${x} ${y}) rotate(${r}) scale(${s})`;
  if (kind === "progestin")
    return (
      <g transform={at} opacity={o}>
        <path d="M0-9L7.8-4.5V4.5L0 9L-7.8 4.5V-4.5Z" fill={INK.progestin} stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M-3.5-3.8L0-5.8L3.5-3.8" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
      </g>
    );
  if (kind === "estrogen")
    return (
      <g transform={at} opacity={o}>
        <circle r="8" fill={INK.estrogen} stroke="#fff" strokeWidth="1.6" />
        <path d="M-4-3A5 5 0 0 1 0-5" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".7" />
      </g>
    );
  if (kind === "copper")
    return (
      <g transform={at} opacity={o}>
        <path d="M0-8L6.5 0L0 8L-6.5 0Z" fill={INK.copper} stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
      </g>
    );
  return (
    <g transform={at} opacity={o} fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-7-10L5 0L-7 10" stroke="#fff" strokeWidth="9" />
      <path d="M-7-10L5 0L-7 10" stroke={INK.teal} strokeWidth="5" />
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
    // Inner layers run a little past a cut end, so two joined vessels show no line.
    <g fill="none" strokeLinecap={cap === "butt" ? "square" : cap} strokeLinejoin="round">
      <path d={d} stroke="#A65C68" strokeWidth={w} strokeLinecap={cap} />
      <path d={d} stroke="#CC7F84" strokeWidth={w * 0.88} />
      <path d={d} stroke="#F0CBC6" strokeWidth={w * 0.66} />
      <path d={d} stroke="#F8E0DB" strokeWidth={w * 0.3} opacity=".7" />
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
      <path d={shape(1)} fill="#A65C68" />
      <path d={shape(0.88)} fill="#CC7F84" />
      <path d={shape(0.66)} fill="#F0CBC6" />
      <path d={shape(0.3)} fill="#F8E0DB" opacity=".7" />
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

/* ---------- Brain and ovary, joined by blood ---------- */

const HEAD = "M70 336C74 296 62 266 44 234C16 186 22 108 72 64C122 22 208 20 246 70C266 96 268 122 266 146C268 158 284 176 288 190C290 199 280 203 273 205C276 212 277 218 271 224C276 230 272 238 267 242C270 258 262 270 240 270C224 270 215 275 212 292C210 306 212 320 216 336Z";
const PITUITARY: Pt = [196, 216];
export const IN_ROUTE = route([[-60, 470], [70, 462], [150, 420], [178, 330], [190, 236]]);
export const SIGNAL_ROUTE = route([[214, 222], [330, 214], [450, 236], [520, 296], [548, 344]]);

const Head = memo(function Head({ paint }: { paint: Paint }) {
  return (
    <g>
      <path d={HEAD} fill={paint.url("body")} stroke="#CFAE9A" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M62 138C58 88 104 52 156 54C212 56 246 92 242 138C240 166 214 180 186 180C150 182 124 192 98 180C76 172 64 160 62 138Z" fill={paint.url("brain")} stroke="#BC8084" strokeWidth="2" />
      <g fill="none" stroke="#C48A8C" strokeWidth="2.6" strokeLinecap="round" opacity=".75">
        <path d="M84 120C98 100 116 110 124 92M108 158C122 134 146 146 152 122M140 78C152 92 172 82 180 98M172 156C176 136 200 144 206 122M206 90C214 100 226 104 230 118M78 148C88 142 94 148 100 142" />
      </g>
      <path d="M134 176C130 196 118 204 118 236" stroke="#D29B9B" strokeWidth="15" fill="none" strokeLinecap="round" />
      <path d="M184 178C188 190 192 196 194 206" stroke="#B9727B" strokeWidth="7" fill="none" strokeLinecap="round" />
      <ellipse cx={PITUITARY[0]} cy={PITUITARY[1]} rx="15" ry="11" fill="#A8525F" stroke="#fff" strokeWidth="2.5" />
    </g>
  );
});

export type AxisState = {
  /** Hormones reaching the brain: when they start, or null for none. */
  arrive: number | null;
  kinds: SignalKind[];
  /** Strength of the LH signal, 0 to 1, at this moment. */
  signal: number;
  ovary: OvaryState;
};

/**
 * The brain sends LH down to the ovary; hormones from the method come up and
 * quieten it. Drawn as one connected picture in the board's own units.
 */
export function BrainAndOvary({ paint, t, state }: { paint: Paint; t: number; state: AxisState }) {
  const { arrive, kinds, signal, ovary } = state;
  const settled = arrive === null ? 0 : seg(t, arrive + 1.4, arrive + 3);
  return (
    <g>
      <Head paint={paint} />
      <Vessel d={IN_ROUTE.d} w={44} cap="butt" />
      <Cells t={t} path={IN_ROUTE} count={13} spread={18} size={0.9} />
      {/* The signal's route is always there. It empties when the signal stops. */}
      <path d={SIGNAL_ROUTE.d} fill="none" stroke="#fff" strokeWidth="24" strokeLinecap="round" opacity=".85" />
      <path d={SIGNAL_ROUTE.d} fill="none" stroke={INK.teal} strokeWidth="2" strokeDasharray="2 9" strokeLinecap="round" opacity={0.35 + 0.35 * signal} />
      <circle cx={PITUITARY[0]} cy={PITUITARY[1]} r="44" fill={paint.url("tealGlow")} opacity={signal * (0.65 + 0.35 * Math.sin(t * 4.4))} />
      <circle cx={PITUITARY[0]} cy={PITUITARY[1]} r="50" fill={paint.url("glow")} opacity={settled} />
      {Array.from({ length: 6 }, (_, i) => {
        const u = cyclic(i / 6 + t * 0.2);
        const p = SIGNAL_ROUTE.at(u);
        // Signals already on their way arrive; new ones stop being sent.
        return <Signal key={i} kind="lh" x={p.x} y={p.y} r={p.angle} s={0.95} o={Math.min(1, u * 9, (1 - u) * 9) * clamp01(signal * 2.2 - (1 - u) * 1.2)} />;
      })}
      <At x={590} y={420} s={0.98}>
        <Ovary paint={paint} t={t} state={ovary} />
      </At>
      {arrive !== null && <Flow t={t} path={IN_ROUTE} kind={kinds} count={9} start={arrive} gap={0.3} travel={2} spread={9} s={0.95} />}
      {arrive !== null &&
        Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2 + 0.4, k = seg(t, arrive + 1.6 + i * 0.22, arrive + 2.4 + i * 0.22);
          return <Signal key={i} kind={kinds[i % kinds.length]} x={PITUITARY[0] + Math.cos(a) * 27 * (1.4 - 0.4 * k)} y={PITUITARY[1] + Math.sin(a) * 23 * (1.4 - 0.4 * k)} s={0.8} o={k} />;
        })}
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

export const CAPILLARY: Pt[] = [[240, 470], [262, 400], [270, 330], [300, 286], [338, 300], [350, 356], [392, 330], [416, 282], [452, 290], [466, 352], [498, 400], [520, 470]];
/** Where the brain-and-ovary picture sits, further along the same vessel. */
export const NEXT = 1040;
/** Where the local vessel meets that picture. Drawn past it, so no gap shows. */
export const JOIN: Pt = [NEXT - 60, 470];
const PAST: Pt = [NEXT - 44, 469.5];
export const SKIN_VESSEL = route([[-60, 486], [120, 478], [300, 488], [480, 478], [640, 482], [860, 470], JOIN, PAST]);
export const pastJoin = (points: Pt[]) => route([...points, PAST]);

/** A block of skin: surface, outer layer, inner layer with vessels, and fat. */
export const Skin = memo(function Skin({ paint, right = 800, fat = true }: { paint: Paint; right?: number; fat?: boolean }) {
  const ridge = (y: number, deep: number, step: number) => {
    let d = `M-60 ${y}`;
    for (let x = -60; x < right; x += step) d += `C${x + step * 0.25} ${y + deep} ${x + step * 0.35} ${y + deep} ${x + step * 0.5} ${y}C${x + step * 0.65} ${y - deep * 0.35} ${x + step * 0.75} ${y - deep * 0.35} ${x + step} ${y}`;
    return d;
  };
  return (
    <g>
      <path d={`M${right} 166L${right + 90} 84V640H${right}Z`} fill="#D9A596" />
      <path d={`M${right} 166L${right + 90} 84V148L${right} 228Z`} fill="#CF957B" />
      <path d={`M-60 166L30 84H${right + 90}L${right} 166Z`} fill={paint.url("skinTop")} />
      <path d={`M-60 166H${right}V600H-60Z`} fill={paint.url("dermis")} />
      {fat && (
        <g>
          <path d={`M-60 540H${right}V640H-60Z`} fill="#EBCF9F" />
          {Array.from({ length: Math.ceil((right + 60) / 62) }, (_, i) => (
            <g key={i}>
              <ellipse cx={-30 + i * 62} cy={572 + (i % 2) * 9} rx="37" ry="30" fill={paint.url("fat")} stroke="#DDBE8A" strokeWidth="1.6" />
              <ellipse cx={-2 + i * 62} cy={622 - (i % 3) * 5} rx="35" ry="27" fill={paint.url("fat")} stroke="#DDBE8A" strokeWidth="1.6" />
            </g>
          ))}
        </g>
      )}
      <path d={`${ridge(226, 34, 74)}L${right} 166H-60Z`} fill={paint.url("epidermis")} />
      <path d={ridge(226, 34, 74)} fill="none" stroke="#CE977F" strokeWidth="3" />
      <path d={`M-60 180H${right}`} stroke="#F6DFD0" strokeWidth="9" opacity=".9" />
      <path d={`M-60 166H${right}`} stroke="#D9AE97" strokeWidth="2" />
      <g stroke="#DDA79A" strokeWidth="2" fill="none" opacity=".5" strokeLinecap="round">
        {Array.from({ length: 26 }, (_, i) => {
          const x = -40 + scatter(i, 2) * (right + 20), y = 290 + scatter(i, 6) * 170;
          return <path key={i} d={`M${x} ${y}c14-8 26 6 42-3`} />;
        })}
      </g>
    </g>
  );
});

export const Capillaries = memo(function Capillaries() {
  const r = route(CAPILLARY);
  return <Vessel d={r.d} w={19} cap="butt" />;
});
