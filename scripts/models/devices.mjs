import { clamp, cone, mesh, smax, smin, spline } from "./field.mjs";
import { bend } from "./anatomy.mjs";

/**
 * Two generic, unbranded devices. They are authored where they sit in the
 * uterus, so both share one anchor and never need moving at run time.
 * Wire and threads are drawn thicker than life so they can be seen.
 */
const ARM = 1.2, ARM_Y = 1.35, FOOT = -1.5;
export const ANCHOR = { y: 1.78 };
const [lo, hi] = [ANCHOR.y + FOOT, ANCHOR.y + ARM_Y];
const tilt = Math.atan2(bend(hi) - bend(lo), hi - lo);
const ANCHOR_Z = (bend(lo) + bend(hi)) / 2 - 0.06;
const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];

export const toWorld = ([x, y, z]) => [x, ANCHOR.y + y * cos - z * sin, ANCHOR_Z + y * sin + z * cos];
const turn = ([x, y, z]) => [x, y * cos - z * sin, y * sin + z * cos];

/* ---------- T-shaped frame ---------- */

const arm = Array.from({ length: 25 }, (_, i) => {
  const t = i / 24;
  return [t * ARM, ARM_Y - 0.2 * t * t, 0, 0.088 - 0.012 * t];
});
function armsField(x, y, z) {
  const ax = Math.abs(x);
  let d = Math.hypot(ax - ARM, y - (ARM_Y - 0.2), z) - 0.098;
  for (let i = 0; i < arm.length - 1; i++) d = Math.min(d, cone(ax, y, z, arm[i], arm[i + 1], arm[i][3], arm[i + 1][3]));
  return d;
}
function frameField(x, y, z) {
  const stem = cone(x, y, z, [0, ARM_Y, 0], [0, FOOT + 0.1, 0], 0.07, 0.066);
  const foot = Math.hypot(x, y - FOOT, z * 1.35) - 0.125;
  const eye = Math.hypot(x, y - FOOT + 0.015) - 0.048;
  return smax(smin(smin(armsField(x, y, z), stem, 0.13), foot, 0.09), -eye, 0.03);
}
/** Negative in the stem. The arms droop below its top, so width matters too. */
const stemRegion = (x, y) => Math.max(y - 1.12, Math.abs(x) - 0.3);

/* ---------- Swept and turned parts ---------- */

/** A round tube along a path, using frames that do not twist. */
function tube(path, radius, sides, taperEnds = true) {
  const positions = [], normals = [], indices = [];
  let up = [0, 0, 1];
  path.forEach((p, i) => {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)];
    let t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const l = Math.hypot(...t);
    t = t.map((v) => v / l);
    const dot = up[0] * t[0] + up[1] * t[1] + up[2] * t[2];
    up = up.map((v, d) => v - dot * t[d]);
    const ul = Math.hypot(...up);
    up = up.map((v) => v / ul);
    const side = [t[1] * up[2] - t[2] * up[1], t[2] * up[0] - t[0] * up[2], t[0] * up[1] - t[1] * up[0]];
    const end = Math.min(i, path.length - 1 - i);
    const r = taperEnds ? radius * [0.02, 0.75][end] || (end > 1 ? radius : radius * 0.02) : radius;
    for (let s = 0; s < sides; s++) {
      const q = (s / sides) * Math.PI * 2, c = Math.cos(q), k = Math.sin(q);
      const n = up.map((v, d) => v * c + side[d] * k);
      positions.push(p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r);
      normals.push(...n);
      if (i > 0) {
        const o = i * sides, m = o - sides, e = (s + 1) % sides;
        indices.push(m + s, o + s, m + e, m + e, o + s, o + e);
      }
    }
  });
  return { positions, normals, indices };
}

/** A profile of [radius, y] turned around the stem. */
function lathe(profile, sides) {
  const positions = [], normals = [], indices = [];
  profile.forEach(([r, y], i) => {
    const a = profile[Math.max(0, i - 1)], b = profile[Math.min(profile.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nr = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l;
    for (let s = 0; s < sides; s++) {
      const q = (s / sides) * Math.PI * 2;
      positions.push(r * Math.cos(q), y, r * Math.sin(q));
      normals.push(nr * Math.cos(q), ny, nr * Math.sin(q));
      if (i > 0) {
        const o = i * sides, m = o - sides, e = (s + 1) % sides;
        indices.push(m + s, m + e, o + s, m + e, o + e, o + s);
      }
    }
  });
  return { positions, normals, indices };
}

function helix() {
  const top = 0.92, bottom = -1.16, turns = 29, wire = 0.031, r = 0.07 + wire * 0.95;
  const steps = turns * 30;
  return tube(
    Array.from({ length: steps + 1 }, (_, i) => {
      const t = i / steps, a = t * turns * Math.PI * 2;
      return [Math.cos(a) * r, top + (bottom - top) * t, Math.sin(a) * r];
    }),
    wire,
    9,
  );
}

function reservoir() {
  const top = 0.94, bottom = -1.18, r = 0.232, f = 0.075;
  const p = [[0.066, top], [r - f, top]];
  for (let i = 1; i <= 7; i++) p.push([r - f + Math.sin((i / 7) * (Math.PI / 2)) * f, top - f + Math.cos((i / 7) * (Math.PI / 2)) * f]);
  // Two shallow bands so the sleeve reads as a separate part.
  const band = (y) => p.push([r, y + 0.03], [r - 0.012, y + 0.018], [r - 0.012, y - 0.018], [r, y - 0.03]);
  band(top - 0.2);
  for (let i = 1; i < 6; i++) p.push([r, top - 0.23 + (bottom - top + 0.46) * (i / 6)]);
  band(bottom + 0.2);
  for (let i = 0; i <= 7; i++) p.push([r - f + Math.cos((i / 7) * (Math.PI / 2)) * f, bottom + f - Math.sin((i / 7) * (Math.PI / 2)) * f]);
  p.push([0.066, bottom]);
  return lathe(p, 56);
}

const place = (m) => {
  const positions = new Float32Array(m.positions.length), normals = new Float32Array(m.normals.length);
  for (let i = 0; i < m.positions.length; i += 3) {
    positions.set(toWorld([m.positions[i], m.positions[i + 1], m.positions[i + 2]]), i);
    normals.set(turn([m.normals[i], m.normals[i + 1], m.normals[i + 2]]), i);
  }
  return { positions, normals, indices: new Uint32Array(m.indices) };
};
const join = (list) => {
  const out = { positions: [], normals: [], indices: [] };
  for (const m of list) {
    const base = out.positions.length / 3;
    for (const v of m.positions) out.positions.push(v);
    for (const v of m.normals) out.normals.push(v);
    for (const v of m.indices) out.indices.push(v + base);
  }
  return { positions: new Float32Array(out.positions), normals: new Float32Array(out.normals), indices: new Uint32Array(out.indices) };
};

const THREAD = 0.017;
/** Curling freely, for the device on its own. */
const freeThreads = () =>
  place(
    join([
      tube(spline([[-0.012, FOOT - 0.03, 0.02], [-0.05, FOOT - 0.4, 0.05], [-0.02, FOOT - 0.85, 0.02], [-0.2, FOOT - 1.35, 0.1], [-0.34, FOOT - 1.6, 0.22]], 9), THREAD, 8),
      tube(spline([[0.012, FOOT - 0.03, -0.01], [0.05, FOOT - 0.42, -0.04], [0.06, FOOT - 0.9, 0.0], [0.24, FOOT - 1.4, -0.06], [0.44, FOOT - 1.62, 0.0]], 9), THREAD, 8),
    ]),
  );
/** Hanging through the cervical canal into the top of the vagina. */
const placedThreads = () => {
  const [, y, z] = toWorld([0, FOOT - 0.03, 0]);
  return join([
    tube(spline([[-0.015, y, z], [-0.035, y - 0.6, 0.02], [-0.045, -1.4, 0.03], [-0.04, -2.6, 0.03], [-0.1, -3.2, 0.06], [-0.26, -3.75, 0.1]], 9), THREAD, 8),
    tube(spline([[0.015, y, z], [0.03, y - 0.6, 0.0], [0.045, -1.4, 0.01], [0.04, -2.6, 0.02], [0.12, -3.25, 0.02], [0.3, -3.65, 0.06]], 9), THREAD, 8),
  ]);
};

const cut = (f) => mesh(f, [[-1.4, -1.75, -0.24], [1.4, 1.56, 0.24]], 0.014);

export function buildDevice(kind) {
  const frame = place(cut((x, y, z) => smax(frameField(x, y, z) + 0.2 * Math.max(0, stemRegion(x, y) * -1), -0.05 - stemRegion(x, y), 0.004)));
  const stem = place(cut((x, y, z) => smax(frameField(x, y, z) + 0.2 * Math.max(0, stemRegion(x, y)), stemRegion(x, y) - 0.05, 0.004)));
  return [
    { name: "frame", ...frame, triangles: 7000 },
    { name: "stem", ...stem, triangles: 5000 },
    kind === "copper" ? { name: "coil", ...place(helix()) } : { name: "reservoir", ...place(reservoir()) },
    { name: "threads_free", ...freeThreads() },
    { name: "threads_placed", ...placedThreads() },
  ];
}

/** Used by checks: a point is inside the device's widest outline. */
export const deviceField = (kind) => (x, y, z) => {
  const dy = y - ANCHOR.y, dz = z - ANCHOR_Z;
  const ly = dy * cos + dz * sin, lz = -dy * sin + dz * cos;
  const sleeve = kind === "copper" ? 0.135 : 0.232;
  const sleeveD = Math.max(Math.hypot(x, lz) - sleeve, Math.abs(ly + 0.12) - 1.06);
  return Math.min(frameField(x, ly, lz), sleeveD, clamp(1e9, 0, 1e9));
};
