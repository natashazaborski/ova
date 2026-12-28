/** Timing and path helpers. Everything is a pure function of time. */
export type Pt = [number, number];

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const smoother = (k: number) => k * k * k * (k * (k * 6 - 15) + 10);

/** Straight progress from 0 to 1 between two moments. */
export const lin = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
/** The same with a soft start and stop. */
export const seg = (t: number, a: number, b: number) => smoother(lin(t, a, b));
/** Rises between a and b, then falls between c and d. */
export const pulse = (t: number, a: number, b: number, c: number, d: number) => Math.min(seg(t, a, b), 1 - seg(t, c, d));
/** 0 to 1 repeating, offset per item, for flows that never bunch up. */
export const cyclic = (v: number) => ((v % 1) + 1) % 1;

export type CameraKey = { t: number; x: number; y: number; z: number };

/** Eases between framings. Zoom is interpolated so its speed feels even. */
export function camera(t: number, keys: CameraKey[]): Omit<CameraKey, "t"> {
  const next = keys.findIndex((key) => key.t > t);
  if (next === 0) return keys[0];
  if (next === -1) return keys[keys.length - 1];
  const [a, b] = [keys[next - 1], keys[next]];
  const k = seg(t, a.t, b.t);
  const z = Math.exp(lerp(Math.log(a.z), Math.log(b.z), k));
  // Pan in step with the zoom, so the subject does not swing across the frame.
  const w = Math.abs(b.z - a.z) < 1e-3 ? k : (1 / a.z - 1 / z) / (1 / a.z - 1 / b.z);
  return { x: lerp(a.x, b.x, w), y: lerp(a.y, b.y, w), z };
}

export type Route = { d: string; at: (u: number) => { x: number; y: number; angle: number }; length: number };

/** A smooth line through points, walkable at an even pace. */
export function route(points: Pt[], samples = 24): Route {
  const dense: Pt[] = [];
  const p = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))];
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b, c, e] = [p(i - 1), p(i), p(i + 1), p(i + 2)];
    const c1: Pt = [b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6];
    const c2: Pt = [c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6];
    d += `C${[...c1, ...c2, ...c].map((v) => Math.round(v * 100) / 100).join(" ")}`;
    for (let s = 0; s < samples; s++) {
      const k = s / samples, m = 1 - k;
      dense.push([0, 1].map((n) => m ** 3 * b[n] + 3 * m * m * k * c1[n] + 3 * m * k * k * c2[n] + k ** 3 * c[n]) as Pt);
    }
  }
  dense.push(points[points.length - 1]);
  const lengths = [0];
  for (let i = 1; i < dense.length; i++) lengths.push(lengths[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
  const total = lengths[lengths.length - 1];
  return {
    d,
    length: total,
    at(u) {
      const goal = clamp01(u) * total;
      let lo = 0, hi = lengths.length - 1;
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1;
        if (lengths[mid] <= goal) lo = mid;
        else hi = mid;
      }
      const k = (goal - lengths[lo]) / (lengths[hi] - lengths[lo] || 1);
      const [a, b] = [dense[lo], dense[hi]];
      return { x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k), angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI };
    },
  };
}

/** Blends two outlines drawn with the same commands. */
export function tweenPath(a: string, b: string, k: number): string {
  if (k <= 0) return a;
  if (k >= 1) return b;
  const goal = b.match(/-?\d*\.?\d+/g) ?? [];
  let i = 0;
  return a.replace(/-?\d*\.?\d+/g, (v) => ` ${Math.round(lerp(Number(v), Number(goal[i++]), k) * 100) / 100}`);
}

/** Repeatable scatter from 0 to 1. The same index always gives the same value. */
export const scatter = (i: number, salt = 0) => cyclic(Math.sin(i * 127.1 + salt * 311.7) * 43758.5453);
