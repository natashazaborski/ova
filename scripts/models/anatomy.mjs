import { clamp, cone, ellipsoid, mix, noise, outline, smax, smin, smoothstep, spline, sweep } from "./field.mjs";

/**
 * Original schematic anatomy, in centimetres. Front is +z. The person faces
 * the viewer, so their left is +x. The internal os sits at y = 0.
 *
 * Proportions follow a typical adult, non-pregnant uterus: about 7.5 cm long
 * and 5 to 5.5 cm wide. Deliberate simplifications, all for clinical review:
 *  - the uterus is nearly upright, with only a slight forward curve
 *  - the cavity is held open; in life its walls touch
 *  - tubes are shortened, and ligaments other than the ovarian are left out
 */

/** Slight forward curve, applied to everything. */
export const bend = (y) => (y > 0 ? 0.03 * y * y : 0);
/** The section passes in front of the device, so the device stays inside. */
export const CUT = 0.32;

const mirrored = (half) => [...half, ...half.slice(1, -1).reverse().map(([x, y]) => [-x, y])];

/* ---------- Uterus ---------- */

function uterusSolid(x, y, z) {
  const ax = Math.abs(x);
  const dome = ellipsoid(ax, y - 2.95, z, 2.62, 2.0, 1.6);
  // One continuous profile from the narrow lower end up into the dome.
  const t = smoothstep(-0.9, 3.3, y), w = mix(1.0, 2.2, t), d = mix(0.96, 1.42, t);
  const taper = smax(smax((Math.hypot(ax / w, z / d) - 1) * Math.min(w, d), y - 2.9, 1.1), -0.9 - y, 0.3);
  const cornu = cone(ax, y, z, [1.65, 3.5, 0], [2.85, 4.0, 0], 0.78, 0.23);
  const body = smin(smin(dome, taper, 0.7), cornu, 0.5);
  const cervix = smax(cone(ax, y, z / 0.95, [0, -0.2, 0], [0, -1.75, 0], 1.03, 1.2) * 0.95, -2.62 - y, 0.55);
  return smin(body, cervix, 0.4);
}

/** Inner face of the muscle: a flat triangle that narrows into the canal. */
const cavityOutline = outline(
  mirrored(
    spline(
      [
        [0, 3.6], [0.75, 3.64], [1.45, 3.75], [2.08, 3.9], [2.0, 3.5], [1.62, 2.7], [1.12, 1.8], [0.66, 0.95], [0.38, 0.35],
        [0.31, 0], [0.34, -0.45], [0.42, -1.2], [0.36, -1.95], [0.24, -2.4], [0.22, -2.9], [0, -2.95],
      ],
      8,
    ),
  ),
);

export function cavity(x, y, z) {
  const inBody = smoothstep(-0.1, 1.5, y);
  const depth = mix(0.56, 0.74, inBody), round = mix(0.27, 0.34, inBody);
  const u = cavityOutline(x, y) + round, w = Math.abs(z) - depth + round;
  return Math.hypot(Math.max(u, 0), Math.max(w, 0)) + Math.min(Math.max(u, w), 0) - round;
}

/** Thickness of the lining: full in the body, tapering toward the cervix. */
const liningDepth = (y, full) => mix(0.085, full, smoothstep(0.1, 1.5, y));
export const lumen = (x, y, z, full) => cavity(x, y, z) + liningDepth(y, full);
const canalLumen = (x, y, z) => cavity(x, y, z) + 0.1;

/* ---------- Vagina ---------- */

function vaginaSolid(x, y, z, inset) {
  const t = smoothstep(-1.4, -4.6, y);
  const w = mix(1.78, 1.42, t) - inset, d = mix(1.42, 0.92, t) - inset;
  const ring = (Math.hypot(x / w, z / d) - 1) * Math.min(w, d);
  return smax(ring, y + 1.2 + inset * 1.1, inset ? 0.6 : 1.3);
}
function vaginaWall(x, y, z) {
  // Shallow folds inside, fading out near the cervix.
  const folds = 0.04 * Math.sin(y * 8.5 + 0.9 * Math.sin(x * 2.2)) * smoothstep(-2.7, -3.5, y);
  // The top blends onto the cervix instead of ending in a rim.
  const outer = smin(vaginaSolid(x, y, z, 0), uterusSolid(x, y, z) + 0.3, 1.2);
  const wall = smax(outer, -(vaginaSolid(x, y, z, 0.32) + folds), 0.1);
  // Reaches just under the cervix surface, so the join is a clean line.
  return smax(smax(wall, -(uterusSolid(x, y, z) + 0.24), 0.02), -6 - y, 0.14);
}

/* ---------- Tubes, ovaries, ligaments (patient's left; right is mirrored) ---------- */

const tubePath = spline(
  [
    [2.6, 3.9, 0, 0.2], [3.35, 4.2, 0.08, 0.19], [4.1, 4.12, -0.06, 0.22], [4.85, 4.5, 0.02, 0.3], [5.65, 4.66, -0.08, 0.38],
    [6.35, 4.42, -0.22, 0.42], [6.78, 3.92, -0.36, 0.42], [6.86, 3.5, -0.42, 0.46],
  ],
  7,
);
const tubeBody = sweep(tubePath);

const MOUTH = { from: [6.84, 3.75, -0.39], to: [6.72, 3.12, -0.44] };
const fingers = Array.from({ length: 19 }, (_, i) => {
  const a = (i / 19) * Math.PI * 2 + 0.16 * Math.sin(i * 5.1);
  const length = 0.5 + 0.17 * Math.sin(i * 2.7 + 1);
  const [cx, cy, cz] = MOUTH.to;
  // A ring across the mouth: one axis sideways, one front to back.
  const rx = Math.cos(a), rz = Math.sin(a);
  const p = (r, down) => [cx + rx * r - 0.18 * down, cy + 0.16 * rx * r - down, cz + rz * r];
  const curl = 0.14 * Math.sin(i * 3.3);
  return sweep(
    spline([[...p(0.54, -0.08), 0.1], [...p(0.74, length * 0.4), 0.085], [...p(0.9 + curl, length * 0.78), 0.066], [...p(0.94 + curl * 2, length), 0.036]], 3),
  );
});
/** The one long fringe that reaches the ovary. */
const reach = sweep(spline([[6.45, 3.05, -0.44, 0.12], [6.3, 2.85, -0.42, 0.1], [6.12, 2.72, -0.38, 0.08]], 4));

function tubeLeft(x, y, z) {
  let d = tubeBody(x, y, z);
  if (x < 3.8) {
    // Widens where it meets the uterus and ends out of sight inside the wall.
    const wall = uterusSolid(x, y, z);
    d = smax(smax(smin(d, wall + 0.06, 0.32), -(wall + 0.2), 0.02), z - (CUT - 0.03), 0.1);
  }
  if (y < 4.3 && x > 5.4) {
    const flare = cone(x, y, z, MOUTH.from, MOUTH.to, 0.42, 0.66);
    const hollow = cone(x, y, z, [6.8, 3.52, -0.4], [6.68, 2.9, -0.45], 0.16, 0.62);
    d = smin(d, smax(flare, MOUTH.to[1] - 0.02 - y, 0.12), 0.2);
    let fringe = reach(x, y, z);
    for (const f of fingers) fringe = smin(fringe, f(x, y, z), 0.13);
    d = smax(smin(d, fringe, 0.1), -hollow, 0.08);
  }
  return d;
}

const OVARY = { c: [4.75, 2.15, -0.4], tilt: 0.42 };
function ovaryLeft(x, y, z) {
  const dx = x - OVARY.c[0], dy = y - OVARY.c[1], dz = z - OVARY.c[2];
  const u = dx * Math.cos(OVARY.tilt) + dy * Math.sin(OVARY.tilt), v = -dx * Math.sin(OVARY.tilt) + dy * Math.cos(OVARY.tilt);
  // Gentle unevenness only. No open or bleeding follicles.
  const bumps = 0.05 * (noise(u * 2.1 + 5, v * 2.1 + 3, dz * 2.1 + 9) - 0.5) + 0.012 * (noise(u * 4.5, v * 4.5, dz * 4.5) - 0.5);
  return ellipsoid(u, v + 0.08 * u * u * 0.4, dz, 1.56, 0.92, 0.78) + bumps;
}
const ligamentLeft = sweep(spline([[2.0, 3.2, -0.35, 0.13], [2.7, 2.75, -0.45, 0.11], [3.3, 2.0, -0.45, 0.13], [3.7, 1.75, -0.42, 0.18]], 5));

/* ---------- Named parts, in curved world space ---------- */

const curved = (f) => (x, y, z) => f(x, y, z - bend(y));
const flip = (f) => (x, y, z) => f(-x, y, z);
/**
 * Splits one organ into two parts. Each part carries on a little past the
 * split while sinking under its neighbour, so they meet in one clean line.
 */
const LAP = 0.1;
const sink = (over) => 0.22 * Math.max(0, over);
const above = (f) => (x, y, z) => smax(f(x, y, z) + sink(-y), -LAP - y, 0.01);
const below = (f) => (x, y, z) => smax(f(x, y, z) + sink(y), y - LAP, 0.01);
const section = (f, at = CUT) => (x, y, z) => smax(f(x, y, z), z - at, 0.07);

const muscleWall = (x, y, z) => smax(uterusSolid(x, y, z), -cavity(x, y, z), 0.06);
const lining = (full) => (x, y, z) => smax(smax(cavity(x, y, z) + 0.01, -lumen(x, y, z, full), 0.06), 0.1 - y, 0.04);
const canal = (x, y, z) => smax(smax(cavity(x, y, z) + 0.01, -canalLumen(x, y, z), 0.05), smax(y - 0.08, -2.58 - y, 0.03), 0.04);
const ligament = (x, y, z) => smax(smax(ligamentLeft(x, y, z), -(uterusSolid(x, y, z) - 0.005), 0.02), -(ovaryLeft(x, y, z) - 0.005), 0.02);

const bodyBox = [[-3.1, -0.2, -1.9], [3.1, 5.2, 2.7]];
const cervixBox = [[-1.6, -2.8, -1.5], [1.6, 0.3, 1.5]];
const cavityBox = [[-2.3, -0.1, -1], [2.3, 4.2, 1.6]];
const vaginaBox = [[-2, -6.2, -1.7], [2, 0.3, 1.7]];
const tubeBox = [[2.0, 1.9, -1.6], [8.2, 5.3, 1.6]];
const ovaryBox = [[2.9, 0.9, -1.5], [6.6, 3.4, 1.0]];
const ligamentBox = [[1.6, 1.4, -0.9], [4.2, 3.6, 0.7]];
const flipBox = ([a, b]) => [[-b[0], a[1], a[2]], [-a[0], b[1], b[2]]];

const both = (name, f, box, extra) => [
  { name: `${name}_left`, f: curved(f), box, ...extra },
  { name: `${name}_right`, f: curved(flip(f)), box: flipBox(box), ...extra },
];

/** `set` says when a part shows: always, only whole, or only in section. */
export const PARTS = [
  { name: "uterus_whole", set: "whole", organ: curved(uterusSolid), f: curved(above(uterusSolid)), box: bodyBox, step: 0.05, triangles: 14000 },
  { name: "cervix_whole", set: "whole", organ: curved(muscleWall), f: curved(below(muscleWall)), box: cervixBox, step: 0.04, triangles: 8000 },
  { name: "vagina_whole", set: "whole", f: curved(vaginaWall), box: vaginaBox, step: 0.045, triangles: 12000 },
  { name: "uterus_section", set: "section", organ: curved(section(muscleWall)), f: curved(above(section(muscleWall))), box: bodyBox, step: 0.036, triangles: 26000 },
  { name: "cervix_section", set: "section", organ: curved(section(muscleWall)), f: curved(below(section(muscleWall))), box: cervixBox, step: 0.032, triangles: 12000 },
  { name: "vagina_section", set: "section", f: curved(section(vaginaWall, CUT - 0.012)), box: vaginaBox, step: 0.038, triangles: 16000 },
  { name: "lining_usual", set: "section", f: curved(section(lining(0.3), CUT - 0.004)), box: cavityBox, step: 0.026, triangles: 18000 },
  { name: "lining_thin", set: "section", f: curved(section(lining(0.1), CUT - 0.004)), box: cavityBox, step: 0.024, triangles: 18000 },
  { name: "cervical_canal", set: "section", f: curved(section(canal, CUT - 0.004)), box: [[-0.7, -2.75, -0.75], [0.7, 0.2, 0.55]], step: 0.02, triangles: 7000 },
  ...both("tube", tubeLeft, tubeBox, { set: "always", step: 0.034, triangles: 20000 }),
  ...both("ovary", ovaryLeft, ovaryBox, { set: "always", step: 0.05, triangles: 6000 }),
  ...both("ligament", ligament, ligamentBox, { set: "always", step: 0.036, triangles: 2000 }),
];

const only = (names) => PARTS.filter((p) => names.includes(p.set)).map((p) => p.f);
const union = (list) => (x, y, z) => list.reduce((d, f) => Math.min(d, f(x, y, z)), Infinity);
const wholeScene = union(only(["whole", "always"])), sectionScene = union(only(["section", "always"]));

/** Baked soft shading and slight colour variation, stored per vertex. */
export function shade(part, p, n) {
  const scene = part.set === "whole" ? wholeScene : sectionScene;
  let open = 0, total = 0;
  for (const [reach, weight] of [[0.1, 1], [0.28, 1], [0.6, 0.9], [1.1, 0.6]]) {
    const d = scene(p[0] + n[0] * reach, p[1] + n[1] * reach, p[2] + n[2] * reach);
    open += weight * clamp(d / reach, 0, 1);
    total += weight;
  }
  const light = mix(0.42, 1, Math.pow(open / total, 0.8));
  let tone = 0.95 + 0.1 * (noise(p[0] * 1.7, p[1] * 1.7, p[2] * 1.7) - 0.5);
  const onCut = part.set === "section" && Math.abs(p[2] - bend(p[1]) - CUT) < 0.03 && n[2] > 0.8;
  if (onCut && part.name === "uterus_section") {
    // Faint layered muscle, running around the cavity.
    const around = cavity(p[0], p[1], 0);
    tone = 1 - 0.09 * noise(around * 9, Math.atan2(p[0], p[1] - 2.4) * 5, 3) - 0.05 * noise(p[0] * 14, p[1] * 14, 1);
  }
  let [r, g, b] = [1, 1, 1];
  if (part.name.startsWith("cervix")) {
    // Uterus and cervix are one organ, so the colour changes gradually.
    const t = smoothstep(0, -1.1, p[1]);
    [r, g, b] = [mix(1, 0.93, t), mix(1, 0.82, t), mix(1, 0.88, t)];
  }
  // Shaded areas stay warm instead of turning grey.
  return [mix(0.86, 1, light) * mix(0.62, 1, light) * tone * r, light * tone * g, mix(0.94, 1, light) * light * tone * b];
}
