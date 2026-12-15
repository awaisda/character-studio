// Small math kit: vectors, rotations, easing, seeded RNG, convex hull. No dependencies.
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => { u = clamp(u); return u * u * (3 - 2 * u); };
export const ease = {
  linear: (u) => clamp(u),
  inOut: smooth,
  out: (u) => 1 - (1 - clamp(u)) ** 3,
  in: (u) => clamp(u) ** 3,
  // overshoot then settle (back-out)
  back: (u) => { u = clamp(u); const c = 1.4; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; },
};
export const DEG = Math.PI / 180;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
export const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// 3x3 matrices as flat arrays, row-major. Angles in degrees.
export const I3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
export function mm(a, b) {
  const r = new Array(9);
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++)
    r[i * 3 + j] = a[i * 3] * b[j] + a[i * 3 + 1] * b[3 + j] + a[i * 3 + 2] * b[6 + j];
  return r;
}
export const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
// yaw about Y (positive turns the front toward screen right), pitch about X (positive looks down), roll about Z
export function rotY(deg) { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [c, 0, s, 0, 1, 0, -s, 0, c]; }
export function rotX(deg) { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [1, 0, 0, 0, c, -s, 0, s, c]; }
export function rotZ(deg) { const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG); return [c, -s, 0, s, c, 0, 0, 0, 1]; }
export const rotYXZ = (yaw, pitch, roll) => mm(rotY(yaw), mm(rotX(pitch), rotZ(roll)));
// rotation about an arbitrary unit axis (Rodrigues)
export function rotAxis(axis, deg) {
  const [x, y, z] = norm(axis), c = Math.cos(deg * DEG), s = Math.sin(deg * DEG), t = 1 - c;
  return [t * x * x + c, t * x * y - s * z, t * x * z + s * y, t * x * y + s * z, t * y * y + c, t * y * z - s * x, t * x * z - s * y, t * y * z + s * x, t * z * z + c];
}
// matrix whose columns are the given axes
export const basis = (x, y, z) => [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];

// mulberry32: deterministic RNG. Never use Math.random in animation code.
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// smooth deterministic 1D noise in [-1,1]
export function noise1(seed, t) {
  const i = Math.floor(t), f = t - i;
  const h = (n) => { const r = rng((seed * 7919 + n * 104729) >>> 0); return r() * 2 - 1; };
  return lerp(h(i), h(i + 1), smooth(f));
}

// Andrew's monotone chain hull on 2D points [[x,y],...], counter-clockwise
export function hull(pts) {
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// drop hull points closer than minD to keep paths light
export function thin(pts, minD) {
  const out = [];
  for (const q of pts) if (!out.length || dist2(out[out.length - 1], q) >= minD) out.push(q);
  if (out.length > 3 && dist2(out[0], out[out.length - 1]) < minD) out.pop();
  return out;
}
