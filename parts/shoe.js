// Designed shoe part: a slim school loafer as a section model (like parts/head.js).
// Foot space: x to the foot's side, h up from the ground, z forward from the ankle; lengths in units of the shoe length L.
// A measured side profile (sole with toe spring, low heel, vamp rising to the instep, collar dipping at the ankle) and a
// top-view footprint (almond toe, widest at the ball) give one cross-section per row; the rows are projected by the
// caller's fp(x, h, z) -> screen [x, y, z], and the outline of their union is traced ONCE (marching squares on a distance field).
import { hull } from "../engine/math.js";

const D2R = Math.PI / 180;
// [u from heel 0 to toe 1, half-width, top of upper, bottom of sole, top of sole]; widest 0.38 L at the ball (u 0.68)
// heel block L/12 high, waist raised behind the ball, toe spring 6 deg over the last 22%
const SPRING = Math.tan(6 * D2R);
const spring = (rows, from) => rows.map(([u, w, t, b, s]) => { const sp = Math.max(0, u - from) * SPRING; return [u, w, t + sp, b + sp, s + sp]; });
const LOAFER = spring([
  [0.0, 0.05, 0.22, 0, 0.083], [0.04, 0.11, 0.25, 0, 0.083], [0.12, 0.142, 0.25, 0, 0.083], [0.22, 0.145, 0.205, 0, 0.083],
  [0.26, 0.145, 0.215, 0, 0.083], [0.3, 0.148, 0.24, 0.045, 0.078], [0.42, 0.16, 0.26, 0.03, 0.058], [0.55, 0.178, 0.235, 0.008, 0.04],
  [0.68, 0.19, 0.205, 0, 0.035], [0.8, 0.172, 0.18, 0, 0.033], [0.9, 0.14, 0.155, 0, 0.032], [0.96, 0.1, 0.125, 0, 0.031], [0.99, 0.05, 0.095, 0, 0.03], [1, 0.015, 0.065, 0, 0.03],
], 0.78);
// sneaker: thick flat sole all the way, padded collar, round high toe box
const SNEAKER = spring([
  [0.0, 0.06, 0.25, 0, 0.1], [0.04, 0.12, 0.3, 0, 0.1], [0.12, 0.15, 0.31, 0, 0.098], [0.22, 0.152, 0.285, 0, 0.095], [0.3, 0.155, 0.3, 0, 0.092],
  [0.42, 0.168, 0.315, 0, 0.09], [0.55, 0.188, 0.285, 0, 0.087], [0.68, 0.2, 0.25, 0, 0.085], [0.8, 0.188, 0.225, 0, 0.085], [0.9, 0.16, 0.2, 0, 0.085],
  [0.96, 0.122, 0.172, 0, 0.083], [0.99, 0.07, 0.14, 0, 0.08], [1, 0.02, 0.11, 0, 0.078],
], 0.86);
// ankle sits 27% of the length from the heel (side view of a foot)
export const HEEL_Z = -0.27;

const lerp = (a, b, u) => a + (b - a) * u;
function rowAt(ROWS, u) {
  for (let i = 1; i < ROWS.length; i++) if (u <= ROWS[i][0]) { const A = ROWS[i - 1], B = ROWS[i], f = (u - A[0]) / (B[0] - A[0]); return A.map((v, j) => lerp(v, B[j], f)); }
  return ROWS.at(-1);
}
// section point at angle a (0 = outer side, 90 = top, -90 = sole): round dome above, flat bottom below the widest line
function secPt([u, w, t, b], a, grow = 0) {
  const c = Math.cos(a), s = Math.sin(a), hm = b + 0.4 * (t - b), e = s >= 0 ? 2 / 2.4 : 2 / 7;
  return [(w + grow) * Math.sign(c) * Math.abs(c) ** e, hm + ((s >= 0 ? t - hm : hm - b) + grow) * Math.sign(s) * Math.abs(s) ** e, HEEL_Z + u];
}
const sole = ([u, w, , b, st], a) => { const c = Math.cos(a), s = Math.sin(a); return [w * 1.04 * Math.sign(c) * Math.abs(c) ** 0.25, (b + st) / 2 + ((st - b) / 2) * Math.sign(s) * Math.abs(s) ** 0.25, HEEL_Z + u]; };
const ring = (fn, row, n = 16) => Array.from({ length: n }, (_, i) => fn(row, (i / n) * 2 * Math.PI));

// signed distance to a convex polygon (counter-clockwise), exact inside; < 0 = inside
function convexSdf(poly) {
  const E = poly.map((a, i) => { const b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [a[0], a[1], dy / l, -dx / l]; });
  return (x, y) => { let d = -Infinity; for (const [ax, ay, nx, ny] of E) d = Math.max(d, (x - ax) * nx + (y - ay) * ny); return d; };
}
const unionSdf = (polys) => { const sd = polys.map(convexSdf); return (x, y) => Math.min(...sd.map((f) => f(x, y))); };
/** Outline of a union of convex polygons: marching squares on min(sdf), longest loop. */
export const traceUnion = (polys, res) => traceField(unionSdf(polys), polys.flat(), res);
/** Zero contour (< 0 inside) of field over the box of pts: marching squares, longest loop. */
export function traceField(field, all, res = 64) {
  const x0 = Math.min(...all.map((q) => q[0])), y0 = Math.min(...all.map((q) => q[1]));
  const W = Math.max(...all.map((q) => q[0])) - x0, H = Math.max(...all.map((q) => q[1])) - y0, st = Math.max(W, H, 1) / res;
  const nx = Math.ceil(W / st) + 3, ny = Math.ceil(H / st) + 3, ox = x0 - st, oy = y0 - st;
  const F = Array.from({ length: ny }, (_, j) => Array.from({ length: nx }, (_, i) => field(ox + i * st, oy + j * st)));
  const pt = new Map(), adj = new Map();
  const cut = (key, ax, ay, bx, by) => { if (!pt.has(key)) { const fa = F[ay][ax], fb = F[by][bx], t = fa / (fa - fb); pt.set(key, [ox + lerp(ax, bx, t) * st, oy + lerp(ay, by, t) * st]); } return key; };
  const link = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push(q); } };
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [F[j][i], F[j][i + 1], F[j + 1][i + 1], F[j + 1][i]], inn = v.map((x) => x < 0);
    // edges: 0 top, 1 right, 2 bottom, 3 left
    const e = [inn[0] !== inn[1] && cut(`h${i},${j}`, i, j, i + 1, j), inn[1] !== inn[2] && cut(`v${i + 1},${j}`, i + 1, j, i + 1, j + 1), inn[3] !== inn[2] && cut(`h${i},${j + 1}`, i, j + 1, i + 1, j + 1), inn[0] !== inn[3] && cut(`v${i},${j}`, i, j, i, j + 1)];
    const on = [0, 1, 2, 3].filter((k) => e[k]);
    if (on.length === 2) link(e[on[0]], e[on[1]]);
    else if (on.length === 4) {
      // saddle: the centre value decides which corners are joined
      const c = (v[0] + v[1] + v[2] + v[3]) / 4 < 0;
      if (c === inn[0]) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[3], e[0]); link(e[1], e[2]); }
    }
  }
  let best = [];
  const seen = new Set();
  for (const s of adj.keys()) {
    if (seen.has(s)) continue;
    const loop = [];
    let prev = null, cur = s;
    while (cur && !seen.has(cur)) { seen.add(cur); loop.push(pt.get(cur)); const nb = adj.get(cur).find((q) => q !== prev && !seen.has(q)); prev = cur; cur = nb; }
    if (loop.length > best.length) best = loop;
  }
  return best;
}

/** Shoe ("loafers" | "sneakers") at the caller's projection fp(x, h, z) (foot-space units of L). Screen-space pieces for one shoe. */
export function shoeShape(fp, style = "loafers") {
  const sneaker = style === "sneakers", ROWS = sneaker ? SNEAKER : LOAFER;
  const P = (q) => fp(q[0], q[1], q[2]);
  const uRings = ROWS.map((r) => ring(secPt, r).map(P)), sRings = ROWS.map((r) => ring(sole, r).map(P));
  const pair = (R) => R.slice(1).map((r, i) => hull(R[i].concat(r).map((q) => [q[0], q[1]])));
  const uPolys = pair(uRings), solePolys = pair(sRings);
  // painter's test without a z-buffer: a point is hidden when a slice of the upper whose mean depth is clearly nearer covers it
  const p0 = P([0, 0, HEEL_Z]), p1 = P([0, 0, HEEL_Z + 1]), eps = 0.015 * Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]);
  const zOf = (R, i) => (R[i].concat(R[i + 1]).reduce((t, q) => t + q[2], 0)) / (R[i].length * 2);
  const uSd = uPolys.map(convexSdf), uZ = uPolys.map((_, i) => zOf(uRings, i));
  const cover = (x, y, z) => Math.min(Infinity, ...uSd.filter((_, j) => uZ[j] > z + eps).map((f) => f(x, y)));
  const seen = (p) => (p && cover(p[0], p[1], p[2]) > -eps ? p : null);
  // sole band = sole slices minus the nearer upper (the heel block hides behind the toe box from the front)
  const sSd = solePolys.map(convexSdf), sZ = solePolys.map((_, i) => zOf(sRings, i));
  const soleField = (x, y) => Math.min(...sSd.map((f, i) => Math.max(f(x, y), -cover(x, y, sZ[i]))));
  const runs = (pts) => { const out = [[]]; for (const p of pts) p ? out.at(-1).push([p[0], p[1]]) : out.at(-1).length && out.push([]); return out.filter((r) => r.length > 1); };
  const across = (u, a0, a1, n = 12) => runs(Array.from({ length: n + 1 }, (_, i) => seen(P(secPt(rowAt(ROWS, u), (a0 + ((a1 - a0) * i) / n) * D2R, 0.002)))));
  // welt: sole top edge all round the footprint (sides and toe), as visible runs
  const us = Array.from({ length: 25 }, (_, i) => i / 24);
  const weltPt = (u, sg) => { const r = rowAt(ROWS, u); return seen(P([sg * r[1] * 1.04, r[4], HEEL_Z + u + (u === 1 ? 0.004 : 0)])); };
  const welt = runs([...us.map((u) => weltPt(u, 1)), ...us.slice().reverse().map((u) => weltPt(u, -1))]);
  // collar opening: rim from the heel to the throat, on the upper surface at 68 deg either side of the top
  const rim = Array.from({ length: 9 }, (_, i) => 0.03 + (0.39 * i) / 8);
  const collar = [...rim.map((u) => P(secPt(rowAt(ROWS, u), 68 * D2R))), ...rim.slice().reverse().map((u) => P(secPt(rowAt(ROWS, u), 112 * D2R)))];
  return {
    outline: traceUnion([...uPolys, ...solePolys]),
    sole: traceField(soleField, solePolys.flat()),
    collar: collar.map((q) => [q[0], q[1]]),
    // saddle strap edges across the vamp, and a lit ridge along the toe box
    strap: sneaker ? [...across(0.8, 4, 176), ...across(0.1, -10, 60), ...across(0.1, 120, 190)] : [...across(0.47, 18, 162), ...across(0.53, 18, 162)],
    laces: sneaker ? [0.46, 0.54, 0.62, 0.7].flatMap((u) => across(u, 58, 122, 6)) : [],
    ridge: runs(Array.from({ length: 6 }, (_, i) => seen(P(secPt(rowAt(ROWS, 0.7 + i * 0.04), 112 * D2R, 0.002))))),
    welt,
    zmax: Math.max(...sRings.flat().map((q) => q[2]), ...uRings.flat().map((q) => q[2])),
  };
}
