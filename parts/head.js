// Designed head part: face, neck and hair in ONE measured head space, so front / side / back always agree.
// Numbers are measured off the imgzara2 reference (front, side and back crops; 1 ref px = 2.43 units):
// origin on the neck axis at the eye line, x to the viewer's right, y down, z toward the viewer; chin at y 52.
// Each solid (skull+face, hair crown, hanging hair, neck) is a stack of horizontal sections; its outline at any yaw is the
// extremes of the rotated sections, so turning the head never breaks the shape. Strips (fringe and side locks) lie on
// the hair surface. Positive yaw turns the face toward +x.
import { smoothPath } from "./curve.js";

const D2R = Math.PI / 180;
// [y, half-width, front z, back z, nose/lip ridge]: front from the front crop, z from the side crop
// exported: systems/eyes.js derives its face surface from these rows (no copy to drift)
export let HEAD = [
  [-71, 0, -2, -2, 0], [-68, 14, 8, -16, 0], [-62, 26, 22, -30, 0], [-54, 33, 33, -39, 0], [-44, 37, 41, -44, 0], [-32, 38.5, 45.5, -46, 0],
  [-20, 38, 47, -46, 0], [-10, 36.5, 46.5, -44, 0], [0, 35, 45, -40, 0], [8, 34, 44.5, -34, 0.4], [14, 33, 44.5, -26, 1.9], [14.5, 32.9, 44.5, -25.4, 2],
  [17.3, 32.2, 44.5, -22, 3.4], [20, 31.6, 44.2, -17, 4.8], [20.5, 31.5, 44.2, -16, 5], [22.5, 31, 44, -12, 5.7], [23.8, 30.6, 44.1, -9.5, 6.1], [26.5, 29.8, 44.4, -4.2, 3.5],
  [27.6, 29.5, 44.5, -2, 3.1], [29, 29.1, 44.4, -0, 2.5], [32.6, 28.2, 44, 5, 2.6], [34.1, 27, 44, 6.8, 2.7], [36, 25.4, 44, 9, 2.1], [39.1, 22.6, 44, 11.7, 1],
  [40, 21.8, 44, 12.5, 1.2], [42.5, 18.8, 43.8, 14.7, 1.9], [44, 17, 43.6, 16, 1.3], [46.5, 13.2, 42.9, 18.8, 0.3], [48, 11, 42.5, 20.5, 0.2], [50.5, 6.5, 41, 26, 0],
  [52, 3, 39, 33, 0], [52.6, 0, 37, 37, 0],
];
// hair crown shell: front width from the front crop, front/back from the side and back crops
let CROWN = [
  [-82, 0, -14, -14], [-78, 24, 4, -32], [-72, 38, 20, -44], [-64, 48, 36, -52], [-53, 56, 46, -58], [-40, 60.5, 51, -62.5],
  [-28, 62, 52, -63], [-15, 63, 50, -64], [0, 62, 42, -65], [12, 58, 28, -64], [22, 52, 14, -61], [30, 40, 4, -58], [35, 22, -8, -54], [37, 0, -30, -30],
]; // rounded bottom: the U edge seen from the back
// score pass (headscore: hair IoU vs the reference masks): the crown was ~5% too wide and too far forward above the fringe
for (const r of CROWN) { r[1] *= 0.95; if (r[0] >= -78 && r[0] <= -53) r[2] -= 3; }
// long hair hanging behind the shoulders to the waist (side crop: straight back edge at z -67)
let CURTAIN = [[-62, 0, -20, -20], [-50, 40, 20, -55], [-20, 61, 30, -64], [10, 63, 18, -66], [40, 60, -6, -67], [80, 57, -22, -67], [140, 60, -26, -66], [200, 70, -26, -64], [236, 66, -26, -62]];
for (const r of CURTAIN) r[1] *= 0.95;
const NECK = { y0: 34, y1: 78, z0: 10, z1: 6, rx: 14.5, rz: 15 };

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

// [root x, tip x, tip y, half-width, sway]: side-swept fringe (front crop): the gap sits at x 6..20 where the reference
// forehead shows (face-region overlay); locks left of it sweep out to the left, locks right of it to the right, uneven
// pointed tips; locks over the eyes hang to y -9..-1 so the eye tops stay covered (reference); a thin long lock hangs from the gap toward the nose; the outermost locks end beside the outer eye corners
// and swing out to the temples, so in profile they stay behind the eye; the last five are single wisps
let FRINGE = [
  [-50, -54, -2, 5, -1], [-40, -44, -6, 5, 1], [-32, -36, -12, 5, -1], [-25, -29, -4, 4.5, 1.2], [-18, -21, -13, 4.5, -1],
  [-10, -12, -5, 4.5, 1], [2, -1, -9, 4, -1], [18, 27, -18, 4.5, 1.2], [24, 29, -5, 5, -1], [30, 35, -9, 5, 1.3],
  [37, 43, -3, 5, -1], [43, 48, 3, 5, 1], [49, 53, -6, 4.5, -1.2],
  [6, 4, 12, 1.8, -1.2], [-22, -24, -1, 1.6, 1.5], [21, 25, -3, 1.5, 1.4], [36, 42, 5, 1.4, -1.2], [-45, -49, 4, 1.4, 1],
];
// side locks framing the face, down in front of the shoulders: [[x, y, z] centre line], half-width
let SIDE = [
  { pts: [[-42, -30, 20], [-41, 0, 16], [-41, 35, 15], [-44, 75, 22], [-46, 115, 26], [-44, 152, 28]], w: 7.5 },
  { pts: [[-53, -26, 6], [-54, 8, 0], [-55, 45, -4], [-57, 90, 2], [-56, 128, 12], [-53, 162, 18]], w: 8 },
];
const mirrorSides = () => [...SIDE, ...SIDE.map((l) => ({ pts: l.pts.map(([x, y, z]) => [-x * 0.97, y + 4, z]), w: l.w }))];
let SIDES = mirrorSides();
// per-character face shape: spec.head.face replaces HEAD (same row format); missing = default
const HEAD0 = HEAD;
export function useFace(t) { HEAD = t || HEAD0; }
// per-character hairstyle: spec.hair.tables { crown, curtain, fringe, side } replaces these tables (same row formats); missing = default
const HAIR0 = { crown: CROWN, curtain: CURTAIN, fringe: FRINGE, side: SIDE };
let hairNow = HAIR0;
export function useHair(t) {
  const h = t ? { ...HAIR0, ...t } : HAIR0;
  if (h.crown === hairNow.crown && h.curtain === hairNow.curtain && h.fringe === hairNow.fringe && h.side === hairNow.side) return;
  hairNow = h; CROWN = h.crown; CURTAIN = h.curtain; FRINGE = h.fringe; SIDE = h.side; SIDES = mirrorSides(); CHAINS = null;
}
const fringePts = ([rx, tx, ty, , sway], i) => [0, 0.3, 0.6, 0.85, 1].map((t) => { const x = lerp(rx * 0.85, tx, t) + sway * Math.sin(Math.PI * t), y = lerp(-64, ty, t); return [x, y, crownFront(x, y).z + 0.6 + i * 0.01]; });
const hash = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5; return s - Math.floor(s); };
const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
// curtain physics chains: back centre and both side edges, from the nape (pinned) down to the hem
const CURTAIN_Y = [20, 60, 100, 140, 180, 236];
let CHAINS = null;
/** Hair centre lines the physics simulates (part space, root first): curtainN/C/P, side0..3, fringe0..17. */
export function hairChains() {
  if (CHAINS) return CHAINS;
  CHAINS = {};
  for (const [n, m] of [["curtainN", -1], ["curtainC", 0], ["curtainP", 1]]) CHAINS[n] = CURTAIN_Y.map((y) => Math.min(y, CURTAIN.at(-1)[0])).map((y) => { const [, W, zf, zb] = rowAt(CURTAIN, y); return m ? [m * W, y, (zf + zb) / 2] : [0, y, zb]; });
  SIDES.forEach((l, i) => (CHAINS[`side${i}`] = l.pts));
  FRINGE.forEach((f, i) => (CHAINS[`fringe${i}`] = fringePts(f, i)));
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
export function headParts(yaw, pal, { pitch = 0, rig = false, offsets = null } = {}) {
  yaw = ((((yaw + 180) % 360) + 360) % 360) - 180;
  // offsets: { chain: [[dx, dy, dz] per hairChains() point] } part-space hair physics; none = the static sheet
  const Z3 = [0, 0, 0], off = (n, j) => offsets?.[n]?.[j] || Z3;
  const along = (n, y) => { const ys = CURTAIN_Y; if (y <= ys[0]) return Z3; let i = 1; while (i < ys.length - 1 && y > ys[i]) i++; const u = Math.min(1, (y - ys[i - 1]) / (ys[i] - ys[i - 1])), a = off(n, i - 1), b = off(n, i); return [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)]; };
  // curtain section point: blend the centre chain toward the edge chain on its side
  const curtainDisp = offsets && ((q) => { const W = rowAt(CURTAIN, q[1])[1] || 1, u = Math.max(-1, Math.min(1, q[0] / W)), c = along("curtainC", q[1]), e = along(u < 0 ? "curtainN" : "curtainP", q[1]), a = Math.abs(u); return [lerp(c[0], e[0], a), lerp(c[1], e[1], a), lerp(c[2], e[2], a)]; });
  const R = rot(yaw, pitch), cy = Math.cos(yaw * D2R), out = [];
  let faceItem = null;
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

  // 1. hanging hair + crown shell (the dark mass around and behind the head)
  // fanned uneven hem (back crop): 8 seeded clumps of uneven width, pointed tips of uneven length placed off-centre in
  // their clump, two longer locks, tips fanned outward; shallower toward the outer corners. Spans the two edge chains.
  const tips = (() => { const o = outline(CURTAIN, R, CURTAIN[0][0], CURTAIN.at(-1)[0], 4, [], curtainDisp), r = o[Math.floor(o.length / 2) - 1], l = o[Math.floor(o.length / 2)], b = [];
    const n = 8, ws = Array.from({ length: n }, (_, k) => 0.55 + hash(k + 21)), sum = ws.reduce((s, w) => s + w, 0);
    let u0 = 0;
    for (let k = 0; k < n; k++) {
      const u1 = u0 + ws[k] / sum, ut = lerp(u0, u1, 0.3 + 0.4 * hash(k + 41)), c = 1 - 0.7 * (2 * ut - 1) ** 2;
      const len = (8 + 16 * hash(k + 4) + (k === 2 || k === 5 ? 10 : 0)) * c, fan = (ut - 0.5) * 0.25 * len;
      b.push([lerp(r[0], l[0], ut) + fan * Math.sign(l[0] - r[0]), lerp(r[1], l[1], ut) + len, 1]);
      if (k < n - 1) b.push([lerp(r[0], l[0], u1), lerp(r[1], l[1], u1) + 1 + 4 * hash(k + 61), 0]);
      u0 = u1;
    }
    return b; })();
  const mass = backView ? "front" : "behind";
  const curtainD = smoothPath(outline(CURTAIN, R, CURTAIN[0][0], CURTAIN.at(-1)[0], 4, tips, curtainDisp));
  // tonal rim under the fill: only its outer half shows, a soft light silhouette instead of a dark outline
  out.push({ id: "hair.curtainRim", layer: mass, d: curtainD, stroke: pal.hairRim || pal.hairLine, sw: 3.2 });
  out.push({ id: "hair.curtain", layer: mass, d: curtainD, fill: pal.hair });
  clumps("hair.curtain", CURTAIN, -20, CURTAIN.at(-1)[0] + 8, curtainDisp, 14, curtainD, mass, 14);
  if (backView) { const c0 = R([0, 34, -40]), pts = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * 2 * Math.PI; pts.push([c0[0] + 46 * Math.abs(cy) * Math.cos(a), c0[1] + 22 * Math.sin(a)]); }
    out.push({ id: "hair.nape", layer: mass, d: smoothPath(pts), fill: pal.hairShadow, opacity: 0.5 }); }
  const shellD = smoothPath(outline(CROWN, R, -82, 37, 2));
  const sh = outline(CROWN, R, -82, 10, 2), half = sh.length / 2;
  out.push({ id: "hair.shellRim", layer: mass, d: smoothPath([...sh.slice(half), ...sh.slice(0, half)], false), stroke: pal.hairRim || pal.hairLine, sw: 3.2 });
  out.push({ id: "hair.shell", layer: mass, d: shellD, fill: pal.hair });
  clumps("hair.shell", CROWN, -66, 30, null, 18, shellD, mass, 3);
  // dark tonal line on the lower crown edge (side view: keeps the face edge crisp; back: the reference U line)
  out.push({ id: "hair.shellEdge", layer: mass, d: backView ? shellD : smoothPath(outline(CROWN, R, -20, 37, 2), false), stroke: pal.hairLine, sw: 0.9 });

  // 2. side locks on the far side (behind the face)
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
  const locks = SIDES.map((l, i) => { const pts = offsets ? l.pts.map((p, j) => add3(p, off(`side${i}`, j))) : l.pts, s = strip(`hair.side${i}`, pts, l.w);
    // clump texture: a shadow down the inner side of the lock (a light streak here cost front silhouette IoU)
    s.tex = [[ribbon(pts.map((p) => R([p[0] - Math.sign(p[0]) * l.w * 0.45, p[1], p[2]])), 2.2), pal.hairShadow, 1]];
    return s; });
  const pushStrip = (l, layer, sw = 0.7) => { out.push({ id: l.id, layer, d: l.d, fill: pal.hair, at: l.at });
    (l.tex || []).forEach(([d, fill, opacity], j) => out.push({ id: `${l.id}.tex${j}`, layer, d, fill, opacity, clip: l.d, at: l.at }));
    out.push({ id: `${l.id}.edge`, layer, d: l.edge, stroke: pal.hairLine, sw, at: l.at }); };
  for (const l of locks) if (l.z < 0) pushStrip(l, "behind");

  // 3. neck (+ the jaw's shadow on it); hidden in back views by the hair mass drawn after it
  const nc = (y) => { const u = (y - NECK.y0) / (NECK.y1 - NECK.y0), zc = lerp(NECK.z0, NECK.z1, u), x = R([0, y, zc])[0], hw = Math.hypot(NECK.rx * cy, NECK.rz * Math.sin(yaw * D2R)); return [x, hw]; };
  const [nx0, nw0] = nc(NECK.y0), [nx1, nw1] = nc(NECK.y1), faceD = smoothPath(outline(HEAD, R, -71, 52.6, 1.5));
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
    // cel shade, one light from the upper left: the lit skin is the face inset and shifted toward the light, so the shade is a
    // crescent on the far cheek, jaw and under the chin at every yaw (the outline already follows the turning head)
    const lit = smoothPath(outline(HEAD.map((r) => [r[0], Math.max(0, r[1] - 2.2), r[2], r[3], r[4]]), R, -71, 52.6, 1.5));
    out.push({ id: "face.lit", layer: "front", d: mapPath(lit, (x, y) => [x - 1.4, y - 1.8]), fill: pal.skin });
    // nose (reference: a tiny faint tonal mark, y 11..19, a hair left of centre): bridge hint fading with yaw, nostril wing on the near side
    const side = Math.sin(yaw * D2R), cosy = Math.cos(yaw * D2R), f2 = (q) => `${q[0].toFixed(2)} ${q[1].toFixed(2)}`;
    const nA = R([-0.5, 11.5, 46.6]), nB = R([-0.6, 15.2, 48.9]), nC = R([-0.2, 17.8, 50.4]), nD = R([1.4, 18.9, 50]);
    if (cosy > 0.35) out.push({ id: "nose", layer: "front", d: `M ${f2(nA)} C ${f2(nB)} ${f2(nB)} ${f2(nC)} Q ${f2(nC)} ${f2(nD)} ${f2(R([2.2, 18.2, 49.4]))}`, stroke: pal.skinLine, sw: 0.7, opacity: 0.75 * Math.min(1, (cosy - 0.35) * 2.5) });
    if (Math.abs(side) > 0.2) {
      const m = -Math.sign(side), W = [R([m * 2.8, 16.6, 47.6]), R([m * 3.6, 18.8, 48.4]), R([m * 1.6, 20, 49.8])];
      out.push({ id: "nose.wing", layer: "front", d: `M ${f2(W[0])} Q ${f2(W[1])} ${f2(W[2])}`, stroke: pal.skinLine, sw: 0.6, opacity: 0.7 * Math.min(1, (Math.abs(side) - 0.2) * 2) });
    }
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
    for (let d = -55; d <= 55; d += 5) open.push(at(d, -46 + 30 * (d / 55) ** 2));
    // below the cheekbone the edge leaves the face (silhouette + margin): hair frames the cheek without biting the jaw
    const edge = (sgn, y) => { const p = at(sgn * 95, y); return [p[0] + sgn * 8 * Math.abs(cy), y]; };
    open.push(at(55, -3), edge(1, 10), edge(1, 30), [edge(1, 30)[0] + 30, 120], [edge(-1, 30)[0] - 30, 120], edge(-1, 30), edge(-1, 10), at(-55, -3));
    const hole = smoothPath(open.map(([x, y]) => [x, y]), true, 0.3);
    faceItem.clip = hole; out.find((o) => o.id === "face.lit").clip = hole;
    out.push({ id: "hair.hairline", layer: "front", d: hole, stroke: pal.hairShadow, sw: 0.6, opacity: 0.8, clip: faceD });
  }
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
  const ring = (y) => section(CROWN, y, 120).map((p, i) => ({ p: R(p), a: (i / 120) * 360, gap: p[0] > 2 && p[0] < 9 && p[2] > 0 }));
  const top = ring(-41), bot = ring(-32);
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
