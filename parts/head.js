// Designed head part: face, neck and hair in ONE measured head space, so front / side / back always agree.
// Numbers are measured off the imgzara2 reference (front, side and back crops; 1 ref px = 2.43 units):
// origin on the neck axis at the eye line, x to the viewer's right, y down, z toward the viewer; chin at y 52.
// Each solid (skull+face, hair crown, hanging hair, neck) is a stack of horizontal sections; its outline at any yaw is the
// extremes of the rotated sections, so turning the head never breaks the shape. Strips (fringe and side locks) lie on
// the hair surface. Positive yaw turns the face toward +x.
import { smoothPath } from "./curve.js";
import { traceUnion } from "./shoe.js";
import { hull, thin } from "../engine/math.js";
import { smoothRow } from "../systems/figure.js";

const D2R = Math.PI / 180;
// The tables are data: characters/<id>/head.json, set by useHead before every draw (engine/character.js).
// Row formats are in engine/schema.js (HEAD_TABLES), the measuring notes in docs/character-recipe.md.
// HEAD is exported: systems/eyes.js derives its face surface from these rows (no copy to drift)
export let HEAD;
let CROWN, CURTAIN, NECK, FRINGE, SIDES, headNow = null, FACE = null;
// optional tables: FEATURES sizes the eyes, brows and mouth (systems/eyes.js, mouth.js); TAILS = tied hair; EARS = ears and nape show
export let FEATURES = {};
let TAILS = [], TUFTS = [], BALD = null, EARS = null, faceEnd = 52.6, combed = false;

const lerp = (a, b, u) => a + (b - a) * u;
function rowAt(tbl, y) {
  if (y <= tbl[0][0]) return tbl[0];
  for (let i = 1; i < tbl.length; i++) if (y <= tbl[i][0]) { const a = tbl[i - 1], b = tbl[i], u = (y - a[0]) / (b[0] - a[0]); return a.map((v, j) => lerp(v, b[j], u)); }
  return tbl[tbl.length - 1];
}
// section points (superellipse-ish, p 2.3: a slightly flat face front); ridge = narrow nose/lip bump on the centre line
function section(tbl, y, n = 56) {
  const row = rowAt(tbl, y);
  return Array.from({ length: n }, (_, i) => secAt(row, y, (i / n) * 2 * Math.PI));
}
// one section point at angle a (0 = front, toward +x at 90 deg)
function secAt([, W, zf, zb, R = 0], y, a) {
  const zm = (zf + zb) / 2, e = 2 / 2.3, s = Math.sin(a), c = Math.cos(a);
  const x = W * Math.sign(s) * Math.abs(s) ** e;
  let z = zm + (c >= 0 ? zf - zm : zm - zb) * Math.sign(c) * Math.abs(c) ** e;
  if (c > 0 && R) z += R * Math.exp(-((x / 2.6) ** 2));
  return [x, y, z];
}
// yaw about the vertical axis, then pitch (positive = face down) about the camera's x axis
const rot = (yaw, pitch = 0) => {
  const c = Math.cos(yaw * D2R), s = Math.sin(yaw * D2R), cp = Math.cos(pitch * D2R), sp = Math.sin(pitch * D2R);
  return ([x, y, z]) => { const X = x * c + z * s, Z = -x * s + z * c; return [X, y * cp + Z * sp, -y * sp + Z * cp]; };
};

/** Outline of a section stack at a yaw: right edge down, left edge up. bottom: optional points between them. */
function outline(tbl, R, y0, y1, step = 2, bottom = [], disp = null) {
  const right = [], left = [];
  for (let y = y0; y <= y1 + 1e-6; y += step) {
    const sec = section(tbl, Math.min(y, y1)), ps = (disp ? sec.map((q) => add3(q, disp(q))) : sec).map(R);
    let hi = ps[0], lo = ps[0];
    for (const q of ps) { if (q[0] > hi[0]) hi = q; if (q[0] < lo[0]) lo = q; }
    right.push([hi[0], hi[1]]); left.push([lo[0], lo[1]]);
  }
  return [...right, ...bottom, ...left.reverse()];
}

// front surface z of the hair crown at (x, y), and its normal direction (angle from +z toward +x)
function crownFront(x, y) {
  const [, W, zf, zb] = rowAt(CROWN, Math.min(y, -10)), zm = (zf + zb) / 2, e = 2 / 2.3;
  const sx = Math.min(0.999, Math.abs(x) / W), s = sx ** (1 / e), c = Math.sqrt(1 - s * s);
  return { z: zm + (zf - zm) * c ** e, n: Math.atan2(Math.sign(x) * s / W, c / (zf - zm)) };
}

// side locks frame the face on both sides: the right ones mirror the left ones
const mirrorSides = (side) => [...side, ...side.map((l) => ({ pts: l.pts.map(([x, y, z]) => [-x * 0.97, y + 4, z]), w: l.w }))];
/** Rows every ~2 units on a smooth curve: the few data rows would show as corners on a large face. */
const DENSE = new WeakMap(), denseOf = (h) => { if (!DENSE.has(h)) DENSE.set(h, [h.face, h.crown, h.curtain].map(dense)); return DENSE.get(h); };
const dense = (t) => { const n = Math.round((t.at(-1)[0] - t[0][0]) / 2); return Array.from({ length: n + 1 }, (_, i) => smoothRow(t, t[0][0] + ((t.at(-1)[0] - t[0][0]) * i) / n).map((v, j) => (j === 1 ? Math.max(0, v) : v))); };
/** Makes these head tables (head.json) the active ones. */
export function useHead(h) {
  if (!h) throw new Error("no head tables: load characters/<id>/head.json into spec.head (tools/character.mjs)");
  if (h === headNow) return;
  headNow = h; HEAD = h.face; CROWN = h.crown; CURTAIN = h.curtain; NECK = h.neck; FRINGE = h.fringe; SIDES = mirrorSides(h.side); CHAINS = null;
  if (h.features?.eye) [HEAD, CROWN, CURTAIN] = denseOf(h);
  TUFTS = h.tufts ?? []; BALD = h.bald ?? null;
  FEATURES = h.features ?? {}; TAILS = h.tails ?? []; EARS = h.ears ?? null; combed = TAILS.length > 0;
  FACE = HEAD;
  faceEnd = h.features ? h.face.at(-1)[0] : 52.6;
}
/** Opens the jaw by d units: the face below the upper lip goes down with it, chin, beard and outline alike. Call before every draw. */
export function setJaw(d) {
  HEAD = d ? FACE.map((r) => { const u = Math.max(0, Math.min(1, (r[0] - 31) / 14)); return u ? [r[0] + d * u * u * (3 - 2 * u), ...r.slice(1)] : r; }) : FACE;
  if (headNow?.features) faceEnd = headNow.face.at(-1)[0] + d;
}
const fringePts = ([rx, tx, ty, , sway], i) => [0, 0.3, 0.6, 0.85, 1].map((t) => { const x = lerp(rx * 0.85, tx, t) + sway * Math.sin(Math.PI * t), y = lerp(-64, ty, t); return [x, y, crownFront(x, y).z + 0.6 + i * 0.01]; });
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5; return s - Math.floor(s); };
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// curtain physics chains: back centre and both side edges, from the nape (pinned) down to the hem
// back of the skull down to the neck column of the rig: [y, half-width, front z, back z]
const NAPE = [[2, 30, 10, -43], [14, 27, 14, -38], [23, 21, 18, -28], [32, 16.5, 21, -17], [41, 13.5, 22, -9], [50, 12, 22, -4]];
const CURTAIN_Y = [20, 60, 100, 140, 180, 236];
let CHAINS = null;
/** Hair centre lines the physics simulates (part space, root first): curtainN/C/P, side0..3, fringe0..17. */
export function hairChains() {
  if (CHAINS) return CHAINS;
  CHAINS = {};
  // hair that ends at the nape does not swing
  if (!EARS) for (const [n, m] of [["curtainN", -1], ["curtainC", 0], ["curtainP", 1]]) CHAINS[n] = CURTAIN_Y.map((y) => Math.min(y, CURTAIN.at(-1)[0])).map((y) => { const [, W, zf, zb] = rowAt(CURTAIN, y); return m ? [m * W, y, (zf + zb) / 2] : [0, y, zb]; });
  SIDES.forEach((l, i) => (CHAINS[`side${i}`] = l.pts));
  FRINGE.forEach((f, i) => (CHAINS[`fringe${i}`] = fringePts(f, i)));
  TAILS.forEach((t, i) => (CHAINS[`tail${i}`] = t.pts));
  return CHAINS;
}

// eye template (viewer-left eye, outer corner toward -x), centred on (0,0); width ~21 units as measured
const EYE = {
  sclera: "M 8 1 C 5 -5 -4 -7 -9 -1.5 C -7 5 0 8.5 5.5 5.5 Z",
  lash: "M 8.8 1.8 C 6 -6.3 -3.5 -9.4 -9.8 -3.4 L -12.6 -5 C -10.4 -2.2 -9.8 -1 -9.2 0.2 C -3.5 -4.8 4 -4.2 8.8 1.8 Z", // thick upper lash (reference)
  crease: "M 6 -6.5 C 2 -9 -4 -9.2 -8.5 -6.2",
  lower: "M 4.5 6.4 C 0.5 8.2 -4.5 7.4 -7.5 3.8",
};
const EX = 1.32, EY = 0.95;
const nums = (s) => s.match(/-?\d+(\.\d+)?/g).map(Number);
export const mapPath = (s, f) => { const n = nums(s); let i = 0; const o = []; for (let j = 0; j < n.length; j += 2) o.push(...f(n[j], n[j + 1])); return s.replace(/-?\d+(\.\d+)?/g, () => +o[i++].toFixed(2)); };

/**
 * All head items at a yaw (degrees, any value). Each item: { id, layer: "behind" | "front", d | ellipse, fill, stroke, sw,
 * opacity, clip }. "behind" goes behind the body, "front" over it, in array order.
 */
export function headParts(yaw, pal, { pitch = 0, rig = false, offsets = null, beard = "none", fig = false } = {}) {
  yaw = ((((yaw + 180) % 360) + 360) % 360) - 180;
  // offsets: { chain: [[dx, dy, dz] per hairChains() point] } part-space hair physics; none = the static sheet
  const Z3 = [0, 0, 0], off = (n, j) => offsets?.[n]?.[j] || Z3;
  const along = (n, y) => { const ys = CURTAIN_Y; if (y <= ys[0]) return Z3; let i = 1; while (i < ys.length - 1 && y > ys[i]) i++; const u = Math.min(1, (y - ys[i - 1]) / (ys[i] - ys[i - 1])), a = off(n, i - 1), b = off(n, i); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; };
  // curtain section point: blend the centre chain toward the edge chain on its side
  const curtainDisp = offsets && ((q) => { const W = rowAt(CURTAIN, q[1])[1] || 1, u = Math.max(-1, Math.min(1, q[0] / W)), c = along("curtainC", q[1]), e = along(u < 0 ? "curtainN" : "curtainP", q[1]), a = Math.abs(u); return [lerp(c[0], e[0], a), lerp(c[1], e[1], a), lerp(c[2], e[2], a)]; });
  const R = rot(yaw, pitch), cy = Math.cos(yaw * D2R), out = [];
  let faceItem = null, jawLine = null;
  // clump texture on a section stack (artist order: shadow along the clump sides, then lighter warm streaks down a few
  // clump centres): ribbons sit at fixed section angles, so they turn with the yaw and ride the physics offsets
  const ribbon = (ps, w) => {
    const n = ps.length, L = [], Rr = [];
    ps.forEach((p, i) => {
      const a = ps[Math.max(0, i - 1)], b = ps[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, hw = w * Math.sin(Math.PI * (i / (n - 1))) ** 0.6;
      const nx = -(b[1] - a[1]) / l * hw, ny = (b[0] - a[0]) / l * hw;
      L.push([p[0] + nx, p[1] + ny]); Rr.push([p[0] - nx, p[1] - ny]);
    });
    return smoothPath([...L, ...Rr.reverse()], true, 0.4);
  };
  const track = (tbl, a, y0, y1, disp) => {
    if (R([Math.sin(a), 0, Math.cos(a)])[2] < 0.2) return [];
    const o = [];
    for (let y = y0; y <= y1; y += 4) { const p = secAt(rowAt(tbl, y), y, a); o.push(R(disp ? add3(p, disp(p)) : p)); }
    return o;
  };
  const clumps = (id, tbl, y0, y1, disp, n, clip, layer, every) => {
    const sh = [], li = [];
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.35 * hash(k)) / n) * 2 * Math.PI, ya = y0 + (y1 - y0) * 0.2 * hash(k + 9), yb = y1 - (y1 - y0) * 0.25 * hash(k + 5);
      const t = track(tbl, a, ya, yb, disp);
      if (t.length > 2) sh.push(ribbon(t, 1.5 + hash(k + 2)));
      if (k % every === 1) { const t2 = track(tbl, a + Math.PI / n, ya + (yb - ya) * 0.3 * hash(k + 3), yb - (yb - ya) * 0.3 * hash(k + 7), disp); if (t2.length > 2) li.push(ribbon(t2, 1.2)); }
    }
    if (sh.length) out.push({ id: `${id}Shade`, layer, d: sh.join(" "), fill: pal.hairShadow, opacity: 0.6, clip });
    if (li.length) out.push({ id: `${id}Streak`, layer, d: li.join(" "), fill: pal.hairHighlight, opacity: 0.55, clip });
  };
  const backView = Math.abs(yaw) > 100, line = pal.faceLine || "#6B4038";
  const facing = (n) => Math.cos(yaw * D2R + n); // n: surface normal angle from +z toward +x

  const strip = (id, pts, w, sharpTip = true, prof = (t) => (0.45 + 0.55 * Math.min(1, t * 3)) * (1 - t ** 2.2 * 0.95)) => {
    const L = [], Rr = [];
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1), hw = w * prof(t), a = Math.atan2(p[0], p[2] + 8);
      const tx = Math.cos(a), tz = -Math.sin(a);
      L.push(R([p[0] - tx * hw, p[1], p[2] - tz * hw])); Rr.push(R([p[0] + tx * hw, p[1], p[2] + tz * hw]));
    });
    const tip = R(pts[pts.length - 1]);
    const xy = (p) => [p[0], p[1]], tp = [tip[0], tip[1] + 3, sharpTip ? 1 : 0];
    // strand lines: both edges from below the root to the tip (the root melts into the hair above)
    const edge = smoothPath([...L.slice(1, -1).map(xy), tp, ...Rr.slice(1, -1).reverse().map(xy)], false);
    return { id, d: smoothPath([...L.slice(0, -1).map(xy), tp, ...Rr.slice(0, -1).reverse().map(xy)]), edge, z: R(pts[Math.floor(pts.length / 2)])[2], at: pts[Math.floor(pts.length / 2)] };
  };

  // 1. hanging hair + crown shell (the dark mass around and behind the head)
  // fanned uneven hem (back crop): 8 seeded clumps of uneven width, pointed tips of uneven length placed off-centre in
  // their clump, two longer locks, tips fanned outward; shallower toward the outer corners. Spans the two edge chains.
  const tips = (() => { const o = outline(CURTAIN, R, CURTAIN[0][0], CURTAIN.at(-1)[0], 4, [], curtainDisp), r = o[Math.floor(o.length / 2) - 1], l = o[Math.floor(o.length / 2)], b = [];
    const n = 8, ws = Array.from({ length: n }, (_, k) => 0.55 + hash(k + 21)), sum = ws.reduce((s, w) => s + w, 0);
    let u0 = 0;
    for (let k = 0; k < n; k++) {
      const u1 = u0 + ws[k] / sum, ut = lerp(u0, u1, 0.3 + 0.4 * hash(k + 41)), c = 1 - 0.7 * (2 * ut - 1) ** 2;
      const len = (8 + 16 * hash(k + 4) + (k === 2 || k === 5 ? 10 : 0)) * c * (EARS ? 0.2 : 1), fan = (ut - 0.5) * 0.25 * len;
      b.push([lerp(r[0], l[0], ut) + fan * Math.sign(l[0] - r[0]), lerp(r[1], l[1], ut) + len, 1]);
      if (k < n - 1) b.push([lerp(r[0], l[0], u1), lerp(r[1], l[1], u1) + 1 + 4 * hash(k + 61), 0]);
      u0 = u1;
    }
    return b; })();
  const mass = backView ? "front" : "behind";
  const faceD = smoothPath(outline(HEAD, R, -71, faceEnd, 1.5));
  if (EARS) {
    // skin between the jaw, the hairline and the neck, which long hair covers
    out.push({ id: "nape", layer: "behind", d: smoothPath(outline(NAPE, R, NAPE[0][0], NAPE.at(-1)[0], 4)), fill: pal.skin });
    if (backView) out.push({ id: "face.back", layer: "front", d: faceD, fill: pal.skinShade || pal.skinShadow, stroke: line, sw: 0.6 });
  }
  // tied hair: one tapering lock with a split tip, out of a hair band
  const tail = (t, i) => {
    const n0 = out.length;
    const raw = (offsets ? t.pts.map((p, j) => add3(p, off(`tail${i}`, j))) : t.pts).map(R), m = raw.length, C = [], W = [];
    // dense Catmull-Rom centre line: the few data points would show as corners on a wide lock
    for (let a = 0; a < m - 1; a++) for (let s = 0; s < 5; s++) {
      const u = s / 5, [p0, p1, p2, p3] = [raw[Math.max(0, a - 1)], raw[a], raw[a + 1], raw[Math.min(m - 1, a + 2)]];
      C.push([0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u ** 3)));
      W.push(lerp(t.w[a], t.w[a + 1], u));
    }
    C.push(raw[m - 1]); W.push(t.w[m - 1]);
    const n = C.length, dir = (j) => { const a = C[Math.max(0, j - 1)], b = C[Math.min(n - 1, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
    /** Point beside the centre line: o = -1..1 across the lock. */
    const at = (j, o, along = 0) => { const [dx, dy] = dir(j); return [C[j][0] - dy * W[j] * o + dx * along, C[j][1] + dx * W[j] * o + dy * along]; };
    const e = n - 1, w = W[e], id = `hair.tail${i}`, round = (j) => Array.from({ length: 12 }, (_, q) => [C[j][0] + W[j] * Math.cos((q / 6) * Math.PI), C[j][1] + W[j] * Math.sin((q / 6) * Math.PI)]);
    // outline = union of the slices, traced once: side by side offsets crossed over where the lock points at the camera
    const slices = Array.from({ length: Math.ceil(e / 2) }, (_, q) => hull(round(q * 2).concat(round(Math.min(e, q * 2 + 2)))));
    if (!t.bun) for (const [o, half, len] of [[0.6, 0.4, 2], [-0.05, 0.4, 3.1], [-0.65, 0.35, 2.2]]) slices.push(hull([at(e, o - half), at(e, o + half), at(e, o * 1.1, w * len)]));
    const d = smoothPath(thin(traceUnion(slices, 72), 1.2));
    const strand = (o, j0, j1, hw) => ribbon(Array.from({ length: j1 - j0 + 1 }, (_, q) => at(j0 + q, o)), hw), mid = Math.round(n * 0.45);
    out.push({ id: `${id}.rim`, layer: mass, d, stroke: pal.hairRim || pal.hairLine, sw: 3 }, { id, layer: mass, d, fill: pal.hair, stroke: pal.hairLine, sw: 0.9 });
    out.push({ id: `${id}.shade`, layer: mass, d: [strand(0.72, 1, e, w * 0.45), strand(0.28, 3, e - 1, 1.5), strand(-0.12, mid, e, 1.3)].join(" "), fill: pal.hairShadow, opacity: 0.7, clip: d });
    out.push({ id: `${id}.light`, layer: mass, d: [strand(-0.5, 2, mid + 4, 1.9), strand(-0.28, mid, e - 2, 1.1)].join(" "), fill: pal.hairHighlight, opacity: 0.6, clip: d });
    // band: a short puffy ring across the lock where it leaves the head
    if (t.coil) {
      // a coiled bun: the hair winds round its middle, no band
      const c = C[Math.round(e * 0.62)], rr = W[Math.round(e * 0.62)], arc = (f, a0, a1) => Array.from({ length: 9 }, (_, q) => { const a = (a0 + ((a1 - a0) * q) / 8) * D2R; return [c[0] + f * rr * Math.cos(a), c[1] + f * 0.92 * rr * Math.sin(a)]; });
      out.push({ id: `${id}.coil`, layer: mass, d: [ribbon(arc(0.78, 150, 390), 1), ribbon(arc(0.52, -60, 190), 0.95), ribbon(arc(0.26, 60, 300), 0.8)].join(" "), fill: pal.hairLine, opacity: 0.55, clip: d });
      if (near(t)) for (const it of out.slice(n0)) it.near = true;
      return;
    }
    const b = Math.round(t.band * (n - 1)), q = [[1.18, -3.2], [1.3, 0], [1.18, 3.2], [0, 4.2], [-1.18, 3.2], [-1.3, 0], [-1.18, -3.2], [0, -4.2]];
    out.push({ id: `${id}.band`, layer: mass, d: smoothPath(q.map(([o, a]) => at(b, o, a))), fill: pal.accent, stroke: pal.hairLine, sw: 0.9 });
    out.push({ id: `${id}.bandFold`, layer: mass, d: [-0.5, 0.1, 0.65].map((o) => { const a = at(b, o, -3), c = at(b, o * 0.9, 3); return `M ${a[0].toFixed(2)} ${a[1].toFixed(2)} L ${c[0].toFixed(2)} ${c[1].toFixed(2)}`; }).join(" "), stroke: pal.hairLine, sw: 0.5, opacity: 0.5 });
    if (near(t)) for (const it of out.slice(n0)) it.near = true;
  };
  const near = (t) => R(t.pts[1])[2] > R([0, t.pts[1][1], -12])[2]; // a tail on the camera's side lies over the head, the other one behind it
  TAILS.forEach((t, i) => { if (!near(t)) tail(t, i); });
  const curtainD = smoothPath(outline(CURTAIN, R, CURTAIN[0][0], CURTAIN.at(-1)[0], 4, tips, curtainDisp));
  // tonal rim under the fill: only its outer half shows, a soft light silhouette instead of a dark outline
  out.push({ id: "hair.curtainRim", layer: mass, d: curtainD, stroke: pal.hairRim || pal.hairLine, sw: 3.2 });
  out.push({ id: "hair.curtain", layer: mass, d: curtainD, fill: pal.hair });
  clumps("hair.curtain", CURTAIN, -20, CURTAIN.at(-1)[0] + 8, curtainDisp, 14, curtainD, mass, 14);
  if (backView && !EARS) { const c0 = R([0, 34, -40]), pts = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; pts.push([c0[0] + 46 * Math.abs(cy) * Math.cos(a), c0[1] + 22 * Math.sin(a)]); }
    out.push({ id: "hair.nape", layer: mass, d: smoothPath(pts), fill: pal.hairShadow, opacity: 0.5 }); }
  const cTop = CROWN[0][0], cEnd = CROWN.at(-1)[0], shellD = smoothPath(outline(CROWN, R, cTop, cEnd, 2));
  const sh = outline(CROWN, R, cTop, Math.min(10, cEnd), 2), half = sh.length / 2;
  out.push({ id: "hair.shellRim", layer: mass, d: smoothPath([...sh.slice(half), ...sh.slice(0, half)], false), stroke: pal.hairRim || pal.hairLine, sw: 3.2 });
  const tuft = ([p, d, w], i, where) => {
    // a tuft that points at the camera has no outline of its own (it showed as a loop on the hair)
    const q0 = R(p), q1 = R(add3(p, d)); if (fig && Math.hypot(q1[0] - q0[0], q1[1] - q0[1]) < 0.62 * Math.hypot(...d)) return;
    const s = strip(`hair.${where}T${i}`, [0, 0.35, 0.7, 1].map((u) => [p[0] + d[0] * u, p[1] + d[1] * u, p[2] + d[2] * u]), w, true, (t) => (1 - t ** 1.5) * 1.05); out.push({ id: s.id, layer: mass, d: s.d, fill: pal.hair, at: s.at }, { id: `${s.id}.edge`, layer: mass, d: s.edge, stroke: pal.hairLine, sw: 0.8, at: s.at }); };
  const ahead = ([p]) => R(p)[2] > R([0, p[1], -4])[2] + 6;
  TUFTS.forEach((t, i) => { if (!ahead(t)) tuft(t, i, "shell"); });
  out.push({ id: "hair.shell", layer: mass, d: shellD, fill: BALD === null ? pal.hair : pal.skin });
  TUFTS.forEach((t, i) => { if (ahead(t)) tuft(t, i, "shellFront"); });
  if (BALD !== null) {
    // bald on top: the scalp, a light on it, and the hair ring round the sides and the back
    const ring0 = outline(CROWN, R, BALD, cEnd, 2), ringD = smoothPath(ring0.map((q, i) => (i && i < ring0.length - 1 ? q : [q[0], q[1], 1])));
    out.push({ id: "hair.shellLine", layer: mass, d: smoothPath(((q) => [...q.slice(q.length / 2), ...q.slice(0, q.length / 2)])(outline(CROWN, R, cTop, BALD + 4, 2)), false), stroke: line, sw: 0.7 });
    out.push({ id: "hair.shellLight", layer: mass, d: (([x, y]) => smoothPath(Array.from({ length: 12 }, (_, i) => [x + 13 * Math.cos((i * Math.PI) / 6), y + 5 * Math.sin((i * Math.PI) / 6)])))(R([-14, -66, 22])), fill: pal.skinHighlight, opacity: 0.75, clip: shellD });
    out.push({ id: "hair.shellRing", layer: mass, d: ringD, fill: pal.hair, stroke: pal.hairLine, sw: 0.7 });
    clumps("hair.shellR", CROWN, BALD + 2, cEnd - 4, null, 16, ringD, mass, 3);
  } else if (!combed) clumps("hair.shell", CROWN, -66, Math.min(30, cEnd - 7), null, 18, shellD, mass, 3);
  else {
    // combed hair: strands run over the crown from the hairline into the nearest tail
    const cz = (y) => { const r = rowAt(CROWN, y); return (r[2] + r[3]) / 2; }, sh2 = [], li2 = [];
    for (let k = 0; k < 26; k++) {
      const a = (k / 26) * 2 * Math.PI + 0.12, y0 = cEnd - 9 - 22 * Math.max(0, Math.cos(a)), s = secAt(rowAt(CROWN, y0), y0, a);
      const t = TAILS.reduce((b, c) => (Math.abs(c.pts[0][0] - s[0]) < Math.abs(b.pts[0][0] - s[0]) ? c : b)), e = t.pts[0], run = [];
      for (let u = 0; u <= 0.94; u += 0.07) {
        const y = lerp(s[1], Math.max(e[1], cTop + 3), u), x = lerp(s[0], e[0], u), z = lerp(s[2], e[2], u), p = R(secAt(rowAt(CROWN, y), y, Math.atan2(x, z - cz(y))));
        if (R([x, 0, z - cz(y)])[2] < 2) { if (run.length) break; continue; }
        run.push(p);
      }
      if (run.length > 3) (k % 3 ? sh2 : li2).push(ribbon(run, k % 3 ? 1 + 0.8 * hash(k) : 1.1));
    }
    if (sh2.length) out.push({ id: "hair.shellShade", layer: mass, d: sh2.join(" "), fill: pal.hairShadow, opacity: 0.6, clip: shellD });
    if (li2.length) out.push({ id: "hair.shellStreak", layer: mass, d: li2.join(" "), fill: pal.hairHighlight, opacity: 0.5, clip: shellD });
  }
  // dark tonal line on the lower crown edge (side view: keeps the face edge crisp; back: the reference U line)
  if (BALD === null) out.push({ id: "hair.shellEdge", layer: mass, d: backView ? shellD : smoothPath(outline(CROWN, R, -20, cEnd, 2), false), stroke: pal.hairLine, sw: 0.9 });
  TAILS.forEach((t, i) => { if (near(t)) tail(t, i); });

  // ears: a flat shell on the side of the head, leaning back and out
  const drawEars = () => {
    const E = [[0.1, 0.42], [-0.12, 0.2], [-0.2, -0.2], [0.05, -0.5], [0.42, -0.5], [0.62, -0.2], [0.52, 0.14], [0.3, 0.44]], I = [[0.02, -0.22], [0.22, -0.34], [0.42, -0.18], [0.36, 0.08], [0.16, 0.2]];
    for (const m of [-1, 1]) {
      const W = rowAt(HEAD, EARS.y)[1] * 0.97, p = ([u, v]) => R([m * (W + u * 0.42 * EARS.h), EARS.y + v * EARS.h, EARS.z - u * 0.75 * EARS.h]).slice(0, 2);
      if (R([m, 0, backView ? 0.3 : 0])[2] < (backView ? -0.75 : -0.3)) continue;
      const d = smoothPath(E.map(p)), id = `ear${m > 0 ? "L" : "R"}`;
      out.push({ id, layer: "front", d, fill: backView ? pal.skinShade || pal.skinShadow : pal.skin, stroke: line, sw: 0.7, ear: true });
      if (!backView) out.push({ id: `${id}.in`, layer: "front", d: smoothPath(I.map(p), false), stroke: pal.skinLine, sw: 0.7, opacity: 0.8, ear: true });
    }
  };
  // 2. side locks on the far side (behind the face)
  const locks = SIDES.map((l, i) => { const pts = offsets ? l.pts.map((p, j) => add3(p, off(`side${i}`, j))) : l.pts, s = strip(`hair.side${i}`, pts, l.w);
    // clump texture: a shadow down the inner side of the lock (a light streak here cost front silhouette IoU)
    s.tex = [[ribbon(pts.map((p) => R([p[0] - Math.sign(p[0]) * l.w * 0.45, p[1], p[2]])), Math.min(2.2, l.w * 0.3)), pal.hairShadow, 1]];
    return s; });
  const pushStrip = (l, layer, sw = 0.7) => { out.push({ id: l.id, layer, d: l.d, fill: pal.hair, at: l.at });
    (l.tex || []).forEach(([d, fill, opacity], j) => out.push({ id: `${l.id}.tex${j}`, layer, d, fill, opacity, clip: l.d, at: l.at }));
    out.push({ id: `${l.id}.edge`, layer, d: l.edge, stroke: pal.hairLine, sw, at: l.at }); };
  for (const l of locks) if (l.z < 0) pushStrip(l, "behind");

  // 3. neck (+ the jaw's shadow on it); hidden in back views by the hair mass drawn after it
  const nc = (y) => { const u = (y - NECK.y0) / (NECK.y1 - NECK.y0), zc = lerp(NECK.z0, NECK.z1, u), x = R([0, y, zc])[0], hw = Math.hypot(NECK.rx * cy, NECK.rz * Math.sin(yaw * D2R)); return [x, hw]; };
  const [nx0, nw0] = nc(NECK.y0), [nx1, nw1] = nc(NECK.y1);
  if (!backView && !rig) {
  // slim under the jaw, flaring into the shoulders at the collar (front crop)
  const nm = nc(60);
  const neckD = smoothPath([[nx0 - nw0, NECK.y0, 1], [nx0 + nw0, NECK.y0, 1], [nm[0] + nm[1] * 0.97, 60], [nx1 + nw1 * 1.3, NECK.y1, 1], [nx1 - nw1 * 1.3, NECK.y1, 1], [nm[0] - nm[1] * 0.97, 60]], true, 0.4);
  out.push({ id: "neck", layer: "front", d: neckD, fill: pal.skin, stroke: line, sw: 0.6 });
  out.push({ id: "neck.shadow", layer: "front", d: mapPath(faceD, (x, y) => [x + 2 * Math.sin(yaw * D2R), y + 7]), fill: pal.skinShadow, opacity: 0.75, clip: neckD });
  }

  // 4. face + features (only while the face is toward the viewer)
  if (!backView) {
    faceItem = { id: "face", layer: "front", d: faceD, fill: pal.skinShade || pal.skinShadow, stroke: line, sw: 0.6 };
    out.push(faceItem);
    // open side view: the far edge of the face is no edge above the jaw, the cheek runs on to the ear
    const sy = Math.sin(yaw * D2R);
    if (EARS && Math.abs(sy) > 0.5) {
      const o = outline(HEAD, R, -71, faceEnd, 1.5), half = o.length / 2, rear = (i) => (sy > 0 ? i >= half : i < half), y0 = R([0, 36, 0])[1];
      delete faceItem.stroke;
      out.push((jawLine = { id: "face.line", layer: "front", d: smoothPath(o.filter((q, i) => !rear(i) || q[1] > y0), false), stroke: line, sw: 0.6 }));
    }
    // cel shade, one light from the upper left: the lit skin is the face inset and shifted toward the light, so the shade is a
    // crescent on the far cheek, jaw and under the chin at every yaw (the outline already follows the turning head)
    const lit = smoothPath(outline(HEAD.map((r) => [r[0], Math.max(0, r[1] - 2.2), r[2], r[3], r[4]]), R, -71, faceEnd, 1.5));
    out.push({ id: "face.lit", layer: "front", d: mapPath(lit, (x, y) => [x - 1.4, y - 1.8]), fill: pal.skin });
    // nose (reference: a tiny faint tonal mark, y 11..19, a hair left of centre): bridge hint fading with yaw, nostril wing on the near side
    const side = Math.sin(yaw * D2R), cosy = Math.cos(yaw * D2R), f2 = (q) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`;
    if (FEATURES.eye) {
      // nose from the face rows: a base line under the tip, a soft bridge, the wing on the near side; the profile itself is the outline
      const tip = HEAD.reduce((a, r) => (r[4] > a[4] ? r : a)), y = tip[0], big = FEATURES.nose ?? 1, at = (x, dy, dz = 0) => { const r = rowAt(HEAD, y + dy); return R([x * big, y + dy, r[2] + r[4] * Math.exp(-((x / 2.6) ** 2)) + dz]); };
      const go = (id, q, op) => op > 0.02 && out.push({ id, layer: "front", d: smoothPath(q.map((v) => v.slice(0, 2)), false), stroke: pal.skinLine, sw: 1, opacity: op });
      const fr = Math.min(1, Math.max(0, (cosy - 0.3) * 2.2)), m = side < 0 ? 1 : -1;
      go("nose", [at(-3, 1), at(-1.2, 3), at(1.2, 3), at(3, 1)], 0.95 * fr);
      go("nose.bridge", [at(m * -2.4, -9), at(m * -2.6, -5), at(m * -2.2, -2.5)], 0.55 * fr);
      if (Math.abs(side) > 0.25) go("nose.wing", [at(m * 4.2, -2, -1.5), at(m * 5.4, 0.8, -2), at(m * 4, 2.8, -1.5), at(m * 2.8, 2, 0)], 0.85 * Math.min(1, (Math.abs(side) - 0.25) * 3));
    } else {
    const nA = R([-0.5, 11.5, 46.6]), nB = R([-0.6, 15.2, 48.9]), nC = R([-0.2, 17.8, 50.4]), nD = R([1.4, 18.9, 50]);
    if (cosy > 0.35) out.push({ id: "nose", layer: "front", d: `M ${f2(nA)} C ${f2(nB)} ${f2(nB)} ${f2(nC)} Q ${f2(nD)} ${f2(R([2.2, 18.2, 49.4]))}`, stroke: pal.skinLine, sw: 0.7, opacity: 0.75 * Math.min(1, (cosy - 0.35) * 2.5) });
    if (Math.abs(side) > 0.2) {
      const m = -Math.sign(side), W = [R([m * 2.8, 16.6, 47.6]), R([m * 3.6, 18.8, 48.4]), R([m * 1.6, 20, 49.8])];
      out.push({ id: "nose.wing", layer: "front", d: `M ${f2(W[0])} Q ${f2(W[1])} ${f2(W[2])}`, stroke: pal.skinLine, sw: 0.6, opacity: 0.7 * Math.min(1, (Math.abs(side) - 0.2) * 2) });
    }
    }
  }
  if (!backView && beard !== "none") {
    // a point that has turned away is replaced by the silhouette on its side, like the face opening below
    const at = (deg, y) => { const sec = section(HEAD, y, 360).map(R), p = sec[Math.round((deg + 360) % 360)], xs = sec.map((q) => q[0]), far = Math.sign(deg + yaw) || 1, w = Math.max(0, Math.min(1, p[2] / 10)); return [lerp(far > 0 ? Math.max(...xs) + 3 : Math.min(...xs) - 3, p[0], w), p[1]]; };
    const GROWN = HEAD.map((r) => [r[0] > 30 ? 30 + (r[0] - 30) * 1.16 : r[0], r[1] + (r[0] > 10 ? 1.6 : 0), r[2] + 1, r[3], r[4]]), grown = smoothPath(outline(GROWN, R, -71, GROWN.at(-1)[0], 1.5));
    if (beard === "full" && fig) {
      // a beard grows along the jaw: a narrow sideburn out of the hair, the cheek free, stubble at its edge so it melts into the skin
      const run = [[0, 27.5], [12, 28.4], [23, 31], [33, 36.5], [46, 37.5], [58, 33.5], [70, 25], [81, 13], [92, 1], [99, -6]];
      const cover = (up) => { const top = [...run.slice(1).reverse().map(([a, y]) => at(-a, y - up)), ...run.map(([a, y]) => at(a, y - up))], r = top.at(-1), l = top[0]; return smoothPath([...top, [r[0] + 14, 96, 1], [l[0] - 14, 96, 1]], true, 0.75); };
      const d = cover(0), chin = GROWN.at(-1)[0];
      out.push({ id: "beard.stubble2", layer: "front", d: cover(4.6), fill: pal.hair, opacity: 0.16, clip: grown }, { id: "beard.stubble", layer: "front", d: cover(2.2), fill: pal.hair, opacity: 0.35, clip: grown }, { id: "beard", layer: "front", d, fill: pal.hair, clip: grown });
      // short hairs: at the upper edge they leave the beard, on the jaw they follow the fall of the hair
      const hairs = [], hi = [], z = (a, y) => R(secAt(rowAt(HEAD, y), y, a * D2R))[2];
      for (let i = 0; i < 46; i++) { const a = -94 + (i * 188) / 45, j = Math.abs(a), k = run.findIndex((q) => q[0] >= j), [a0, y0] = run[Math.max(0, k - 1)], [a1, y1] = run[k < 0 ? 9 : k], y = lerp(y0, y1, a1 > a0 ? (j - a0) / (a1 - a0) : 0); if (j < 14 || z(a, y) < 3) continue; hairs.push(ribbon([at(a, y - 2.4 - 2 * hash(i)), at(a - Math.sign(a) * 1.2, y + 1), at(a - Math.sign(a) * 2.4, y + 4)], 0.55)); }
      for (let i = 0; i < 26; i++) { const a = -74 + i * 5.9, v = 0.1 + 0.5 * hash(i + 3), y0 = lerp(40, chin - 3, v), y1 = Math.min(chin - 0.5, y0 + 6 + 4 * hash(i)); if (z(a, Math.min(y0, faceEnd - 6)) < 4) continue; (i % 4 === 1 ? hi : hairs).push(ribbon([at(a, y0), at(a * 0.96, (y0 + y1) / 2), at(a * 0.9, y1)], 0.6)); }
      out.push({ id: "beard.hairs", layer: "front", d: hairs.join(" "), fill: pal.hairShadow, opacity: 0.8, clip: grown });
      if (hi.length) out.push({ id: "beard.light", layer: "front", d: hi.join(" "), fill: pal.hairHighlight, opacity: 0.35, clip: grown });
      // the jaw edge is hair too: a soft uneven rim, no hard line
      out.push({ id: "beard.line", layer: "front", d: smoothPath(outline(GROWN, R, 40, chin, 1.5), false), stroke: pal.hairLine, sw: 0.7, opacity: 0.75 });
      const c = R([0, 36.4, 45]), f = Math.max(0.2, cy), o = faceEnd - headNow.face.at(-1)[0];
      out.push({ id: "beard.lip", layer: "front", d: smoothPath(Array.from({ length: 12 }, (_, i) => [c[0] + 8.6 * f * Math.cos((i / 6) * Math.PI), c[1] + 0.35 * o + (4.2 + 0.4 * o) * Math.sin((i / 6) * Math.PI)])), fill: pal.skin });
    } else if (beard === "full") {
      const low = FEATURES.eye ? 3 : 0, top = [[-97, 0], [-84, 14], [-62, 24], [-40, 28], [-22, 25.5], [0, 25], [22, 25.5], [40, 28], [62, 24], [84, 14], [97, 0]].map(([a, y]) => at(a, y + (Math.abs(a) < 30 ? low : 0))), r = top.at(-1), l = top[0];
      const d = smoothPath([...top, [r[0] + 12, 90, 1], [l[0] - 12, 90, 1]], true, 0.6);
      out.push({ id: "beard", layer: "front", d, fill: pal.hair, clip: grown }, { id: "beard.line", layer: "front", d: smoothPath(outline(GROWN, R, 38, GROWN.at(-1)[0], 1.5), false), stroke: pal.hairLine, sw: 0.8 });
      const tex = [-70, -52, -36, -20, -7, 7, 20, 36, 52, 70].filter((a) => R(secAt(rowAt(HEAD, 40), 40, a * D2R))[2] > 4).map((a, i) => ribbon([0, 0.5, 1].map((u) => R(secAt(rowAt(HEAD, 37 + 13 * u), (37 + (faceEnd - 36) * u) * 1, a * D2R * (1 - 0.1 * u)))), 0.8 + 0.5 * hash(i)));
      if (tex.length) out.push({ id: "beard.shade", layer: "front", d: tex.join(" "), fill: pal.hairShadow, opacity: 0.55, clip: d });
      const c = R([0, 34.5, 45]), f = Math.max(0.2, cy);
      out.push({ id: "beard.lip", layer: "front", d: smoothPath(Array.from({ length: 10 }, (_, i) => [c[0] + 8.2 * f * Math.cos((i / 5) * Math.PI), c[1] + 0.6 + 4.8 * Math.sin((i / 5) * Math.PI)])), fill: pal.skin });
    }
    const M = [[0, 23.4], [12, 24], [22, 28], [27, 32.5], [17, 30.6], [7, 29.2], [0, 28.6]], pt = ([a, y]) => at(a, y + (FEATURES.eye ? 3.4 : 0));
    out.push({ id: "beard.moustache", layer: "front", d: smoothPath([...M.map(pt), ...M.slice(1, -1).reverse().map(([a, y]) => pt([-a, y]))], true, 0.7), fill: pal.hair, stroke: pal.hairLine, sw: 0.5, clip: grown });
  }
  // sheet only: the rig draws eyes, brows and mouth with its expressive systems (blink, gaze, lip-sync)
  if (!backView && !rig) {
    for (const [side, x] of [["L", -20.8], ["R", 20.8]]) {
      const n = Math.sign(x) * 28 * D2R, f = facing(n); if (f < 0.12) continue;
      const [ex] = R([x, 0, 33]), sx = f ** 0.85, flip = x < 0 ? 1 : -1;
      const P = (d) => mapPath(d, (u, v) => [ex + flip * u * EX * sx, v * EY]);
      const clip = P(EYE.sclera), ix = ex + flip * 0 * sx;
      out.push({ id: `eye${side}.sclera`, layer: "front", d: clip, fill: pal.sclera });
      out.push({ id: `eye${side}.iris`, layer: "front", ellipse: [ix, 1.6, 8.4 * sx, 7.8], fill: pal.iris, clip });
      out.push({ id: `eye${side}.pupil`, layer: "front", ellipse: [ix, 2.4, 4.2 * sx, 4.4], fill: pal.irisDark, clip });
      out.push({ id: `eye${side}.glow`, layer: "front", ellipse: [ix, 5.2, 4.8 * sx, 2.2], fill: pal.irisGlow, opacity: 0.55, clip });
      out.push({ id: `eye${side}.hi`, layer: "front", ellipse: [ex - flip * 2.6 * sx, -1.6, 1.9 * Math.max(sx, 0.6), 1.9], fill: pal.eyeHighlight, clip });
      out.push({ id: `eye${side}.lash`, layer: "front", d: P(EYE.lash), fill: pal.lash });
      out.push({ id: `eye${side}.crease`, layer: "front", d: P(EYE.crease), stroke: pal.crease, sw: 0.6 });
      out.push({ id: `eye${side}.lower`, layer: "front", d: P(EYE.lower), stroke: pal.lowerLash, sw: 0.55 });
      const [bx] = R([x * 0.98, 0, 37]);
      out.push({ id: `brow${side}`, layer: "front", d: mapPath("M 8 -11 C 2.5 -13.5 -5 -14 -10.5 -10.5", (u, v) => [bx + flip * u * EX * sx, v]), stroke: pal.brow, sw: 0.9 });
    }
    // mouth small and a little open (reference)
    const [mx] = R([0, 32, 45.5]), ms = Math.max(0.25, cy);
    const m = (d) => mapPath(d, (u, v) => [mx + u * ms, 32 + v]);
    out.push({ id: "mouth.inside", layer: "front", d: m("M -2.2 0 C -1.4 -1 1.4 -1 2.2 0 C 1.5 1.9 -1.5 1.9 -2.2 0 Z"), fill: pal.mouthInside });
    out.push({ id: "mouth.line", layer: "front", d: m("M -3.6 -0.5 C -1.9 -1.4 1.9 -1.4 3.6 -0.5"), stroke: pal.mouthLine, sw: 0.75 });
    out.push({ id: "mouth.lip", layer: "front", d: m("M -2.4 2.9 C -0.9 3.8 0.9 3.8 2.4 2.9"), stroke: pal.blushLine, sw: 0.7, opacity: 0.7 });
    for (const x of [-22, 22]) { const f = facing(Math.sign(x) * 35 * D2R); if (f > 0.2) out.push({ id: `blush${x < 0 ? "L" : "R"}`, layer: "front", ellipse: [R([x, 16, 33])[0], 16, 5.5 * f, 2.4], fill: pal.blush, opacity: 0.3 }); }
  }

  // 5. crown cap over the forehead line, fringe locks, near side locks, shine band
  if (!backView) {
    // face opening on the head surface: hairline at y -46 between +-62 deg, down in front of the ears, open below the chin
    // a side of the opening that has turned away is replaced by the face silhouette on that side (else the far edge folds back)
    // a hidden point takes the silhouette its edge crossed on the way from the face centre (sign of deg + yaw);
    // its screen side relative to the axis flips past yaw ~90 and threw the far cheek onto the back of the head (spike)
    const at = (deg, y) => {
      const sec = section(HEAD, y, 360).map(R), p = sec[Math.round((deg + 360) % 360)], xs = sec.map((q) => q[0]);
      const far = Math.sign(deg + yaw) || 1, sil = far > 0 ? Math.max(...xs) + 8 : Math.min(...xs) - 8, w = Math.max(0, Math.min(1, p[2] / 10));
      return [lerp(sil, p[0], w), p[1]];
    };
    const open = [];
    // hairline drops toward the temples (-46 at the centre, -16 at the sides): in profile the temple stays covered
    for (let d = -55; d <= 55; d += 5) open.push(at(d, (BALD === null ? -46 : -60) + (BALD === null ? 30 : 44) * (d / 55) ** 2));
    // below the cheekbone the edge leaves the face (silhouette + margin): hair frames the cheek without biting the jaw
    const edge = (sgn, y) => { const p = at(sgn * 95, y); return [p[0] + sgn * 8 * Math.abs(cy), y]; };
    open.push(at(55, -3), edge(1, 10), edge(1, 30), [edge(1, 30)[0] + 30, 120], [edge(-1, 30)[0] - 30, 120], edge(-1, 30), edge(-1, 10), at(-55, -3));
    const hole = smoothPath(open.map(([x, y]) => [x, y]), true, 0.3);
    faceItem.clip = hole; if (jawLine) jawLine.clip = hole;
    out.find((o) => o.id === "face.lit").clip = hole;
    // beside open ears the hairline stops at the temple: there is no hair edge down the cheek
    if (BALD === null) out.push({ id: "hair.hairline", layer: "front", d: EARS ? smoothPath(open.slice(0, 23).map(([x, y]) => [x, y]), false) : hole, stroke: pal.hairShadow, sw: 0.6, opacity: 0.8, clip: faceD });
  }
  if (EARS) drawEars();
  for (const l of locks) if (l.z >= 0) pushStrip(l, "front");
  const fr = [];
  FRINGE.forEach((f, i) => {
    const w = f[3], rest = fringePts(f, i);
    if (facing(crownFront(rest[2][0], rest[2][1]).n) < 0.05) return;
    const pts = offsets ? rest.map((p, j) => add3(p, off(`fringe${i}`, j))) : rest;
    // fine strands: thinner, softer edge lines than the big masses
    // full width most of the way, pointed only near the tip: a solid fringe that splits into points at its edge
    const ww = w < 2 ? w : w * 1.3, prof = w < 2 ? (t) => Math.min(1, 0.3 + t * 2.4) * (1 - t ** 1.6 * 0.95) : (t) => Math.min(1, 0.5 + t * 2) * (1 - t ** 3.2 * 0.97);
    fr.push([strip(`hair.fringe${i}`, pts, ww, true, prof), w < 2 ? 0.35 : 0.5]);
  });
  // cel cast shadow of the fringe on the forehead (reference): the locks shifted down-right (light upper left) plus a band
  // under their roots, one path so overlaps do not darken twice; clipped to the face opening;
    // over the eyes it stops at y -22: a shadow touching the lids reads as a bigger eye (facereview eye box)
  if (!backView && fr.length) {
    // only a thin shade under the roots: down to -24 it filled the parting gap with a flat brown patch
    const band = smoothPath(outline(HEAD, R, -71, -46, 2));
    out.push({ id: "face.castShadow", layer: "front", d: [band, ...fr.map(([l]) => mapPath(l.d, (x, y) => [x + 1.5, Math.abs(x) > 7 ? Math.min(y + 4, -22) : y + 4]))].join(" "), fill: pal.hairCastShadow || pal.skinShadow, clip: out.find((o) => o.id === "face").clip });
  }
  for (const [l, sw] of fr) pushStrip(l, "front", sw);
  // shine: a straight soft band across the crown (y -40..-32 in all three reference views), split into strands
  if (BALD !== null) return out;
  const ring = (y) => section(CROWN, y, 120).map((p, i) => ({ p: R(p), a: (i / 120) * 360, gap: p[0] > 2 && p[0] < 9 && p[2] > 0 }));
  const top = ring(FEATURES.eye ? -62 : -41), bot = ring(FEATURES.eye ? -55 : -32);
  const runs = [[]];
  const k0 = top.reduce((b, q, i) => (q.p[2] < top[b].p[2] ? i : b), 0);
  for (let k = 0; k < 120; k++) { const i = (k + k0) % 120, ok = top[i].p[2] > 8 && !top[i].gap; if (ok) runs[runs.length - 1].push(i); else if (runs[runs.length - 1].length) runs.push([]); }
  // one continuous band following the head curve, parted only where clumps part (pieces of ~22 samples, seeded
  // lengths); height and thickness drift smoothly along it (no per-sample jitter: it read jagged at pitch +22);
  // every piece tapers to nothing at its ends. One item per band (stable ids however many pieces show).
  const bands = { c: [], a: [], b: [] };
  runs.filter((r) => r.length > 2).forEach((r, j) => {
    for (let s = 0, m = 0; s < r.length; m++) {
      const c = r.slice(s, s + 16 + Math.floor(12 * hash(j * 13 + m)));
      s += c.length + 1;
      if (c.length < 4) continue;
      const ph = 6 * hash(j * 31 + m);
      // three stacked bands (halo, wide, narrow) read as a soft glow with a soft vertical falloff; the band thins toward the silhouette
      for (const [h, op, k] of [[9, 0.13, "c"], [5, 0.24, "a"], [2.4, 0.34, "b"]]) {
        const f = (i, q) => Math.min(1, top[i].p[2] / 30) * (0.85 + 0.2 * Math.sin(q * 0.35 + ph)) * Math.sin(Math.PI * (q + 0.5) / c.length) ** 0.7;
        const mid = (i, q) => (top[i].p[1] + bot[i].p[1]) / 2 + 1.2 * Math.sin(q * 0.25 + ph) + 3 * (hash(j * 7 + m + 3) - 0.5);
        const up = c.map((i, q) => [top[i].p[0], mid(i, q) - h * f(i, q)]), lo = c.map((i, q) => [bot[i].p[0], mid(i, q) + h * f(i, q)]);
        bands[k].push(smoothPath([...up, ...lo.reverse()], true, 0.4)); bands[k].op = op;
      }
    }
  });
  for (const k in bands) if (bands[k].length) out.push({ id: `hair.shine${k}`, layer: "front", d: bands[k].join(" "), fill: pal.hairHighlight, opacity: bands[k].op });
  return out;
}

/** Self-check: tables sorted by y, outlines finite at every yaw. */
export function checkHead(pal) {
  for (const t of [HEAD, CROWN, CURTAIN]) for (let i = 1; i < t.length; i++) if (!(t[i][0] > t[i - 1][0])) throw new Error("table not sorted by y");
  for (let y = -180; y <= 180; y += 15) for (const it of headParts(y, pal)) if (it.d && /NaN|Infinity/.test(it.d)) throw new Error(`bad path ${it.id} at yaw ${y}`);
  return true;
}
