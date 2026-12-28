/** Signed-distance helpers and a surface-nets mesher. Units are centimetres. */

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Blended union, intersection and their rounded edges. */
export const smin = (a, b, k) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - (h * h * k) / 4;
};
export const smax = (a, b, k) => -smin(-a, -b, k);

export function ellipsoid(x, y, z, rx, ry, rz) {
  const k0 = Math.hypot(x / rx, y / ry, z / rz);
  const k1 = Math.hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

/** Distance to a segment whose radius changes along its length. */
export function cone(x, y, z, a, b, ra, rb) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
  const px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - mix(ra, rb, t);
}

/** Catmull-Rom through points of any dimension. */
export function spline(points, steps) {
  const out = [];
  const at = (i) => points[clamp(i, 0, points.length - 1)];
  for (let i = 0; i < points.length - 1; i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      out.push(p1.map((_, d) => 0.5 * (2 * p1[d] + (p2[d] - p0[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t * t + (3 * p1[d] - p0[d] - 3 * p2[d] + p3[d]) * t ** 3)));
    }
  }
  out.push([...points.at(-1)]);
  return out;
}

/** A tube along [x, y, z, radius] samples. */
export function sweep(samples) {
  return (x, y, z) => {
    let d = Infinity;
    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i], b = samples[i + 1];
      d = Math.min(d, cone(x, y, z, a, b, a[3], b[3]));
    }
    return d;
  };
}

/** Signed distance to a closed 2D outline, cached on a fine grid. */
export function outline(points, step = 0.02, margin = 0.9) {
  const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
  const x0 = Math.min(...xs) - margin, y0 = Math.min(...ys) - margin;
  const w = Math.ceil((Math.max(...xs) + margin - x0) / step) + 2;
  const h = Math.ceil((Math.max(...ys) + margin - y0) / step) + 2;
  const grid = new Float32Array(w * h);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const x = x0 + i * step, y = y0 + j * step;
      let best = Infinity, inside = false;
      for (let k = 0, l = points.length - 1; k < points.length; l = k++) {
        const [ax, ay] = points[l], [bx, by] = points[k];
        const ex = bx - ax, ey = by - ay;
        const t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1);
        best = Math.min(best, (x - ax - ex * t) ** 2 + (y - ay - ey * t) ** 2);
        if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside;
      }
      grid[j * w + i] = (inside ? -1 : 1) * Math.sqrt(best);
    }
  return (x, y) => {
    const fx = clamp((x - x0) / step, 0, w - 1.001), fy = clamp((y - y0) / step, 0, h - 1.001);
    const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, o = j * w + i;
    const inGrid = mix(mix(grid[o], grid[o + 1], u), mix(grid[o + w], grid[o + w + 1], u), v);
    const out = Math.hypot(x - (x0 + fx * step), y - (y0 + fy * step));
    return inGrid + out;
  };
}

const hash = (x, y, z) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Smooth value noise from 0 to 1. */
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  const s = (t) => t * t * (3 - 2 * t);
  const u = s(x - i), v = s(y - j), w = s(z - k);
  const at = (a, b, c) => hash(i + a, j + b, k + c);
  return mix(
    mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v),
    mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v),
    w,
  );
}

export function gradient(f, x, y, z, h = 0.012) {
  const g = [f(x + h, y, z) - f(x - h, y, z), f(x, y + h, z) - f(x, y - h, z), f(x, y, z + h) - f(x, y, z - h)];
  const l = Math.hypot(...g) || 1;
  return { n: g.map((v) => v / l), slope: l / (2 * h) };
}

/** Naive surface nets, then each vertex is pulled onto the true surface. */
export function mesh(f, [min, max], step) {
  const n = [0, 1, 2].map((d) => Math.ceil((max[d] - min[d]) / step) + 1);
  const [nx, ny, nz] = n;
  const values = new Float32Array(nx * ny * nz).fill(1);
  const at = (i, j, k) => i + nx * (j + ny * k);
  const B = 6;
  // Skip whole blocks that are clearly far from the surface.
  for (let kb = 0; kb < nz; kb += B)
    for (let jb = 0; jb < ny; jb += B)
      for (let ib = 0; ib < nx; ib += B) {
        const c = f(min[0] + (ib + B / 2) * step, min[1] + (jb + B / 2) * step, min[2] + (kb + B / 2) * step);
        const far = Math.abs(c) > B * step * 1.7;
        for (let k = kb; k < Math.min(kb + B, nz); k++)
          for (let j = jb; j < Math.min(jb + B, ny); j++)
            for (let i = ib; i < Math.min(ib + B, nx); i++)
              values[at(i, j, k)] = far ? c : f(min[0] + i * step, min[1] + j * step, min[2] + k * step);
      }

  const index = new Int32Array(nx * ny * nz).fill(-1);
  const positions = [];
  const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((c) => [c & 1, (c >> 1) & 1, (c >> 2) & 1]);
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++)
    for (let j = 0; j < ny - 1; j++)
      for (let i = 0; i < nx - 1; i++) {
        const v = corners.map(([a, b, c]) => values[at(i + a, j + b, k + c)]);
        let sum = [0, 0, 0], count = 0;
        for (const [a, b] of edges) {
          if (v[a] < 0 === v[b] < 0) continue;
          const t = v[a] / (v[a] - v[b]);
          for (let d = 0; d < 3; d++) sum[d] += mix(corners[a][d], corners[b][d], t);
          count++;
        }
        if (!count) continue;
        index[at(i, j, k)] = positions.length / 3;
        positions.push(min[0] + (i + sum[0] / count) * step, min[1] + (j + sum[1] / count) * step, min[2] + (k + sum[2] / count) * step);
      }

  const indices = [];
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    indices.push(...(flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d]));
  };
  for (let k = 1; k < nz - 1; k++)
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const s = values[at(i, j, k)] < 0;
        if (s !== values[at(i + 1, j, k)] < 0) quad(index[at(i, j - 1, k - 1)], index[at(i, j, k - 1)], index[at(i, j, k)], index[at(i, j - 1, k)], !s);
        if (s !== values[at(i, j + 1, k)] < 0) quad(index[at(i - 1, j, k - 1)], index[at(i - 1, j, k)], index[at(i, j, k)], index[at(i, j, k - 1)], !s);
        if (s !== values[at(i, j, k + 1)] < 0) quad(index[at(i - 1, j - 1, k)], index[at(i, j - 1, k)], index[at(i, j, k)], index[at(i - 1, j, k)], !s);
      }

  const pos = new Float32Array(positions), nor = new Float32Array(positions.length);
  for (let v = 0; v < pos.length; v += 3) {
    let [x, y, z] = [pos[v], pos[v + 1], pos[v + 2]];
    for (let s = 0; s < 3; s++) {
      const { n: g, slope } = gradient(f, x, y, z);
      const d = clamp(f(x, y, z) / Math.max(slope, 0.4), -step * 0.5, step * 0.5) * 0.8;
      x -= g[0] * d; y -= g[1] * d; z -= g[2] * d;
    }
    pos.set([x, y, z], v);
    nor.set(gradient(f, x, y, z, step * 0.45).n, v);
  }
  return { positions: pos, normals: nor, indices: new Uint32Array(indices) };
}
