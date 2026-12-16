// Five-finger hands: 3D finger chains (3 joints each, opposable thumb) projected and depth-sorted.
import { add, sub, mul, cross, norm, dot, mv, rotAxis, clamp, lerp, smooth, hull, thin, DEG } from "../engine/math.js";
import { smoothClosed, smoothOpen } from "../engine/drawlist.js";
import { FIG } from "./figure.js";

// finger joint flex angles in degrees [mcp, pip, dip]; spread in degrees (negative = toward the thumb);
// thumb { curl 0..1, opp 0..1, spread }; optional wrist [extension, radial deviation] in degrees
const C = (a, b, c) => [a, b, c];
const FIST = C(80, 110, 85), STRAIGHT = C(0, 0, 0);
export const HAND_POSES = {
  open: { f: [C(4, 8, 4), C(4, 8, 4), C(6, 10, 5), C(10, 14, 8)], spread: [-11, -3, 5, 13], thumb: { curl: 0.05, opp: 0.05, spread: 0.45 }, wrist: [8, 14] }, // reference: relaxed open hand, wrist turned out a little
  fist: { f: [FIST, FIST, FIST, FIST], spread: [0, 0, 0, 0], thumb: { curl: 0.85, opp: 0.85, spread: 0 } },
  point: { f: [STRAIGHT, FIST, FIST, FIST], spread: [-2, 0, 0, 0], thumb: { curl: 0.75, opp: 0.8, spread: 0 } },
  peace: { f: [STRAIGHT, STRAIGHT, FIST, FIST], spread: [-9, 6, 0, 0], thumb: { curl: 0.8, opp: 0.85, spread: 0 } },
  thumbsUp: { f: [FIST, FIST, FIST, FIST], spread: [0, 0, 0, 0], thumb: { curl: 0, opp: 0, spread: 0.6, up: 1 } },
  thumbsDown: { f: [FIST, FIST, FIST, FIST], spread: [0, 0, 0, 0], thumb: { curl: 0, opp: 0, spread: 0.6, up: 1 } },
  pinch: { f: [C(42, 48, 22), C(50, 60, 40), C(62, 72, 50), C(70, 78, 55)], spread: [0, 2, 4, 7], thumb: { curl: 0.45, opp: 1, spread: 0.2 } },
  holding: { f: [C(48, 58, 42), C(52, 60, 44), C(55, 62, 46), C(58, 64, 48)], spread: [0, 0, 1, 2], thumb: { curl: 0.4, opp: 0.8, spread: 0.3 } },
  relaxed: { f: [C(14, 22, 12), C(20, 28, 16), C(25, 33, 19), C(30, 37, 22)], spread: [-2, 0, 2, 4], thumb: { curl: 0.45, opp: 0.25, spread: -0.2 } }, // thumb lies along the index finger
  expressive: { f: [C(-8, 6, 4), C(0, 10, 6), C(10, 18, 10), C(18, 26, 14)], spread: [-13, -4, 6, 16], thumb: { curl: 0.05, opp: 0.1, spread: 1 } },
  grab: { f: [C(30, 62, 50), C(32, 64, 52), C(34, 66, 52), C(36, 66, 52)], spread: [-10, -3, 5, 12], thumb: { curl: 0.5, opp: 0.55, spread: 0.6 } },
  wave: { f: [C(0, 4, 2), C(0, 4, 2), C(4, 8, 4), C(8, 12, 6)], spread: [-6, -1, 4, 10], thumb: { curl: 0.1, opp: 0.15, spread: 0.8 } },
  handOnHip: { f: [C(10, 18, 10), C(12, 20, 10), C(14, 22, 12), C(16, 24, 12)], spread: [-1, 0, 1, 2], thumb: { curl: 0.2, opp: 0.15, spread: 0.7 } },
  faceTouch: { f: [C(8, 14, 8), C(22, 30, 20), C(45, 60, 40), C(55, 68, 45)], spread: [-4, 0, 3, 6], thumb: { curl: 0.35, opp: 0.5, spread: 0.4 } },
};
export const HAND_POSE_NAMES = Object.keys(HAND_POSES);

// layout (hand-local: u = thumb side, v = toward fingertips, w = palm normal)
// slightly larger than life, as anime hands are drawn for readability
const HS = 1.15;
const sc = (a) => a.map((x) => x * HS);
// phalanx lengths keep the real proximal : middle : distal ratio (about 1 : 0.64 : 0.5);
// arch = how far the knuckle sits toward the palm (transverse metacarpal arch, deepest at the pinky)
const FINGERS = [
  { name: "index", base: sc([6.6, 21, 0]), len: sc([10.21, 6.6, 5.28]), r: 2.0, arch: 0.35 }, // slim, long (reference): thick tubes read as a puppet mitten
  { name: "middle", base: sc([2.1, 22, 0]), len: sc([11.09, 7.13, 5.63]), r: 2.05, arch: 0 },
  { name: "ring", base: sc([-2.5, 21.2, 0]), len: sc([9.59, 6.07, 4.84]), r: 1.95, arch: 0.45 },
  { name: "pinky", base: sc([-6.6, 19.4, 0]), len: sc([6.69, 4.22, 3.61]), r: 1.7, arch: 1.2 },
];
const THUMB = { base: sc([5.2, 4, 3.5]), len: sc([7, 5.4, 4.6]), r: 3.0 }; // short, starts low on the palm (anime hands read badly with a long thumb)
// joint limits in degrees [min, max] for MCP, PIP, DIP
const LIMITS = [[-25, 95], [0, 115], [-8, 90]];

/** Blend two named poses (from -> to by mix). Returns joint angles. */
export function resolvePose(to, from = null, mix = 1) {
  const A = HAND_POSES[from] || HAND_POSES[to] || HAND_POSES.relaxed, B = HAND_POSES[to] || HAND_POSES.relaxed;
  const u = from ? clamp(mix) : 1;
  const wa = A.wrist || [0, 0], wb = B.wrist || [0, 0];
  return {
    f: B.f.map((fb, i) => fb.map((x, j) => lerp(A.f[i][j], x, u))),
    spread: B.spread.map((x, i) => lerp(A.spread[i], x, u)),
    thumb: { curl: lerp(A.thumb.curl, B.thumb.curl, u), opp: lerp(A.thumb.opp, B.thumb.opp, u), spread: lerp(A.thumb.spread, B.thumb.spread, u), up: lerp(A.thumb.up || 0, B.thumb.up || 0, u) },
    wrist: [lerp(wa[0], wb[0], u), lerp(wa[1], wb[1], u)],
  };
}

/** Hand basis in body-local space. Y along the forearm, Z palm normal, T thumb side. */
export function handBasis(skel, p, side) {
  const m = side === "L" ? 1 : -1;
  const el = skel[`elbow${side}`], wr = skel[`wrist${side}`];
  let Y = norm(sub(wr, el));
  let Z0 = [-m, 0, 0]; // palm faces the body by default
  Z0 = norm(sub(Z0, mul(Y, dot(Z0, Y))));
  if (!Number.isFinite(Z0[0]) || Math.hypot(...Z0) < 0.5) Z0 = norm(cross(Y, [0, 0, 1]));
  let Z = mv(rotAxis(Y, p[`hand.${side}.roll`] * (side === "R" ? -1 : 1)), Z0);
  let T = mul(cross(Y, Z), side === "R" ? -1 : 1);
  // wrist flex (toward palm) and side deviation
  const bend = rotAxis(T, p[`hand.${side}.bend`] * (side === "R" ? 1 : -1));
  Y = mv(bend, Y); Z = mv(bend, Z);
  const dev = rotAxis(Z, p[`hand.${side}.side`]);
  Y = mv(dev, Y); T = mv(dev, T);
  return { Y, Z, T, origin: wr };
}

// pose-owned wrist offset in hand-local space: extension (fingers toward the back of the hand), then radial deviation
function wristFn(J) {
  const [e, d] = (J.wrist || [0, 0]).map((x) => x * DEG), ce = Math.cos(e), se = Math.sin(e), cd = Math.cos(d), sd = Math.sin(d);
  return ([u, v, w]) => { const v1 = v * ce + w * se, w1 = -v * se + w * ce; return [u * cd + v1 * sd, -u * sd + v1 * cd, w1]; };
}

export function fingerChains(J) {
  const out = [], W = wristFn(J);
  // palm cupping: the more the fingers flex, the deeper the metacarpal arch
  const cup = clamp(J.f.reduce((s, g) => s + g[0], 0) / (4 * 70));
  const sums = J.f.map((g) => g.reduce((a, b) => a + b, 0));
  FINGERS.forEach((F, i) => {
    let [mcp, pip, dip] = J.f[i].map((a, j) => clamp(a, ...LIMITS[j]));
    // DIP follows PIP (oblique retinacular ligament couples them at about 2/3)
    dip = clamp(dip, 0.5 * pip - 5, 0.8 * pip + 10);
    // abduction shrinks as the MCP flexes (collateral ligaments tighten), so curled fingers converge
    const sp = J.spread[i] * DEG * (1 - 0.7 * smooth(mcp / 90));
    const d0 = [-Math.sin(sp), Math.cos(sp), 0]; // in u,v plane; negative spread fans toward the thumb (+u)
    // curled fingers tuck their knuckles back so the fist has no ledge
    const tuck = 1 - 0.15 * smooth((mcp - 40) / 40);
    let pos = [F.base[0], F.base[1] * tuck, F.base[2] + F.arch * (0.6 + cup) * HS], acc = 0;
    const pts = [pos];
    // a lone straight finger (point) reads too long next to a closed fist: shorten it (continuous in the pose)
    const others = sums.filter((_, gi) => gi !== i).sort((a, b) => b - a);
    const lone = 1 - (FIG.now ? 0.14 : 0.3) * (1 - smooth((sums[i] - 15) / 30)) * smooth((others[1] - 170) / 60);
    [mcp, pip, dip].forEach((ang, j) => {
      acc += ang * DEG;
      const dir = [d0[0] * Math.cos(acc), d0[1] * Math.cos(acc), Math.sin(acc)]; // curls toward the palm (+w)
      pos = add(pos, mul(dir, F.len[j] * lone * (FIG.now ? [0.92, 0.92, 0.95, 1.22][i] : 1))); // figures: a longer little finger, it was lost in the palm
      pts.push(pos);
    });
    out.push({ name: F.name, pts: pts.map(W), r: F.r, bend: [mcp, pip, dip] });
  });
  // thumb: CMC swings the metacarpal across the palm with opposition, then MCP and IP curl
  const th = J.thumb, up = th.up || 0, curl = clamp(th.curl), opp = clamp(th.opp);
  let dirOpen = norm([0.5 + 0.25 * th.spread, 0.8, 0.3]);
  // thumbs-up: thumb sticks out along the radial (thumb-side) axis of the fist
  if (up) dirOpen = norm(lerp3(dirOpen, [0.97, -0.15, 0.1], up));
  const dirOpp = norm([0.25, 0.55, 0.95]);
  const d = norm(lerp3(dirOpen, dirOpp, opp));
  const curlDir = norm(sub([-0.75, 0.2, 0.55], mul(d, dot([-0.75, 0.2, 0.55], d))));
  let pos = THUMB.base, acc = 0;
  const pts = [pos];
  // thumbs-up: the metacarpal stays along the side of the palm (under the thumb pad), only the phalanges stick out
  const dMeta = norm(lerp3(d, norm([0.45, 0.85, 0.3]), up));
  [0.35, 0.8, 0.9].forEach((w, j) => {
    acc += curl * w * 1.25;
    const dj = j ? d : dMeta, cd = j ? curlDir : norm(sub([-0.75, 0.2, 0.55], mul(dMeta, dot([-0.75, 0.2, 0.55], dMeta))));
    const dir = norm(add(mul(dj, Math.cos(acc)), mul(cd, Math.sin(acc))));
    pos = add(pos, mul(dir, THUMB.len[j]));
    pts.push(pos);
  });
  out.push({ name: "thumb", pts: pts.map(W), r: THUMB.r, bend: [0, curl * 100, curl * 112] });
  return out;
}
const lerp3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];

export function drawHands(ctx) {
  for (const s of ["L", "R"]) drawHand(ctx, s);
}

// tapered capsule outline (screen points) along joints `sp` with radius `rad` per joint; mid-phalanx slimmer than its joints
function finger(sp, rad) {
  const pts = [[sp[0][0], sp[0][1]]], radii = [rad[0]];
  for (let j = 1; j < sp.length; j++) {
    pts.push([(sp[j - 1][0] + sp[j][0]) / 2, (sp[j - 1][1] + sp[j][1]) / 2]); radii.push(0.47 * (rad[j - 1] + rad[j]));
    pts.push([sp[j][0], sp[j][1]]); radii.push(rad[j]);
  }
  // unit direction of each segment; a foreshortened (zero-length) segment borrows its neighbour's, else points down
  const n = pts.length, seg = [];
  for (let i = 0; i < n - 1; i++) { const dx = pts[i + 1][0] - pts[i][0], dy = pts[i + 1][1] - pts[i][1], l = Math.hypot(dx, dy); seg.push(l > 1e-3 ? [dx / l, dy / l] : null); }
  for (let i = 1; i < seg.length; i++) seg[i] ||= seg[i - 1];
  for (let i = seg.length - 2; i >= 0; i--) seg[i] ||= seg[i + 1];
  for (let i = 0; i < seg.length; i++) seg[i] ||= [0, 1];
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = seg[Math.max(0, i - 1)], b = seg[Math.min(seg.length - 1, i)];
    let t = [a[0] + b[0], a[1] + b[1]]; const l = Math.hypot(t[0], t[1]); t = l > 1e-3 ? [t[0] / l, t[1] / l] : b;
    L.push([pts[i][0] - t[1] * radii[i], pts[i][1] + t[0] * radii[i]]); R.push([pts[i][0] + t[1] * radii[i], pts[i][1] - t[0] * radii[i]]);
  }
  // round caps: fingertip pad at the end, knuckle dome at the root
  const cap = (c, e, r) => [45, 90, 135].map((a) => { const s = Math.sin(a * DEG), co = Math.cos(a * DEG); return [c[0] + r * (-e[1] * co + e[0] * s), c[1] + r * (e[0] * co + e[1] * s)]; });
  const e1 = seg[seg.length - 1], e0 = seg[0];
  return L.concat(cap(pts[n - 1], e1, radii[n - 1]), R.reverse(), cap(pts[0], [-e0[0], -e0[1]], radii[0]));
}

const mid = (a, b, t = 0.5) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

// ---- one-piece silhouette (techniques.md "One-piece silhouettes"): 2D distance field of the projected
// palm, thumb pad and tapered finger capsules, smooth-min union, traced once by marching squares ----

// signed distance to a convex CCW polygon (negative inside)
function sdPoly(poly, x, y) {
  let dm = Infinity, inside = true;
  for (let i = 0, n = poly.length; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n], ex = b[0] - a[0], ey = b[1] - a[1], px = x - a[0], py = y - a[1];
    if (ex * py - ey * px < 0) inside = false;
    const t = clamp((px * ex + py * ey) / (ex * ex + ey * ey || 1)), dx = px - ex * t, dy = py - ey * t;
    dm = Math.min(dm, dx * dx + dy * dy);
  }
  return inside ? -Math.sqrt(dm) : Math.sqrt(dm);
}
// tapered capsule a->b (radii ra, rb), the mid-phalanx a little slimmer so joints read as slight bumps
function sdCap(c, x, y) {
  const px = x - c.ax, py = y - c.ay, t = clamp((px * c.ex + py * c.ey) / c.ll);
  return Math.hypot(px - c.ex * t, py - c.ey * t) - (c.ra + (c.rb - c.ra) * t) * (1 - 0.1 * t * (1 - t));
}
// polynomial smooth-min: soft webbing where pieces meet, no seam
const smin = (a, b, s) => { const h = Math.max(s - Math.abs(a - b), 0) / s; return Math.min(a, b) - h * h * s * 0.25; };

// marching squares on field f (nx+1 by ny+1 samples, cell h, origin x0,y0) -> closed loops of points
function trace(f, nx, ny, x0, y0, h) {
  const at = (i, j) => f[j * (nx + 1) + i];
  const pos = new Map(), adj = new Map();
  // edge key: horizontal edge (i,j)-(i+1,j) = 2*idx, vertical (i,j)-(i,j+1) = 2*idx+1
  const key = (i, j, v) => 2 * (j * (nx + 1) + i) + v;
  const point = (k, i, j, v) => {
    if (pos.has(k)) return;
    const a = at(i, j), b = v ? at(i, j + 1) : at(i + 1, j), t = a / (a - b);
    pos.set(k, v ? [x0 + i * h, y0 + (j + t) * h] : [x0 + (i + t) * h, y0 + j * h]);
  };
  const link = (p, q) => { (adj.get(p) || adj.set(p, []).get(p)).push(q); (adj.get(q) || adj.set(q, []).get(q)).push(p); };
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = at(i, j) < 0, b = at(i + 1, j) < 0, c = at(i + 1, j + 1) < 0, d = at(i, j + 1) < 0;
    const cs = a | (b << 1) | (c << 2) | (d << 3);
    if (cs === 0 || cs === 15) continue;
    const e = [a !== b && key(i, j, 0), b !== c && key(i + 1, j, 1), d !== c && key(i, j + 1, 0), a !== d && key(i, j, 1)];
    if (e[0] !== false) point(e[0], i, j, 0);
    if (e[1] !== false) point(e[1], i + 1, j, 1);
    if (e[2] !== false) point(e[2], i, j + 1, 0);
    if (e[3] !== false) point(e[3], i, j, 1);
    if (cs === 5 || cs === 10) {
      // saddle: the cell centre decides whether the inside corners join
      const cin = at(i, j) + at(i + 1, j) + at(i + 1, j + 1) + at(i, j + 1) < 0;
      if ((cs === 5) === cin) { link(e[0], e[1]); link(e[2], e[3]); } else { link(e[0], e[3]); link(e[1], e[2]); }
    } else { const [p, q] = e.filter((x) => x !== false); link(p, q); }
  }
  const loops = [], seen = new Set();
  for (const s of adj.keys()) {
    if (seen.has(s)) continue;
    const L = [];
    let prev = -1, cur = s;
    while (cur !== undefined && !seen.has(cur)) {
      seen.add(cur); L.push(pos.get(cur));
      const nb = adj.get(cur), nxt = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur; cur = nxt;
    }
    loops.push(L);
  }
  return loops;
}
const area = (L) => L.reduce((s, p, i) => { const q = L[(i + 1) % L.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function inPoly(L, [x, y]) {
  let c = false;
  for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > y) !== (L[j][1] > y) && x < ((L[j][0] - L[i][0]) * (y - L[i][1])) / (L[j][1] - L[i][1]) + L[i][0]) c = !c;
  return c;
}

/** Closed outline loops (outer CCW, holes CW) of the union of palm polygons and capsules, in screen units. */
export function silhouette(polys, caps, h, s) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const grow = (x, y, r) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  polys.forEach((P) => P.forEach(([x, y]) => grow(x, y, 0)));
  caps.forEach((c) => { grow(c.ax, c.ay, c.ra); grow(c.ax + c.ex, c.ay + c.ey, c.rb); });
  const box = (pts, r) => [Math.min(...pts.map((q) => q[0])) - r, Math.min(...pts.map((q) => q[1])) - r, Math.max(...pts.map((q) => q[0])) + r, Math.max(...pts.map((q) => q[1])) + r];
  const prims = polys.map((P) => ({ b: box(P, 0), r: 0, P })).concat(caps.map((c) => ({ b: box([[c.ax, c.ay], [c.ax + c.ex, c.ay + c.ey]], 0), r: Math.max(c.ra, c.rb), c })));
  x0 -= 2 * h + s; y0 -= 2 * h + s;
  const nx = Math.ceil((x1 - x0 + 2 * h + s) / h), ny = Math.ceil((y1 - y0 + 2 * h + s) / h), f = new Float64Array((nx + 1) * (ny + 1));
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * h, y = y0 + j * h;
    let d = Infinity;
    // skip pieces that cannot change the smooth-min (lower bound past d + s); deep inside, the sign is settled
    for (const q of prims) {
      if (d < -h) break;
      const bx = Math.max(q.b[0] - x, x - q.b[2], 0), by = Math.max(q.b[1] - y, y - q.b[3], 0);
      if (Math.sqrt(bx * bx + by * by) - q.r <= d + s) d = smin(d, q.P ? sdPoly(q.P, x, y) : sdCap(q.c, x, y), s);
    }
    // tiny offset so no sample is exactly on the contour (interpolation never divides by 0)
    f[j * (nx + 1) + i] = d === 0 ? 1e-6 : d;
  }
  // three Laplacian passes take the grid stair-noise out before the spline
  const relax = (L) => L.map((q, i) => { const a = L[(i - 1 + L.length) % L.length], b = L[(i + 1) % L.length]; return [(a[0] + 2 * q[0] + b[0]) / 4, (a[1] + 2 * q[1] + b[1]) / 4]; });
  const loops = trace(f, nx, ny, x0, y0, h).map((L) => thin(relax(relax(relax(L))), (0.9 * h) ** 2)).filter((L) => L.length > 3 && Math.abs(area(L)) > 3 * h * h).sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  // nonzero fill: outer loop CCW, holes inside it CW, separate pieces CCW
  const sgn = (L, want) => (Math.sign(area(L)) === want ? L : L.slice().reverse());
  const round = (L) => { let per = 0; L.forEach((q, i) => { const r = L[(i + 1) % L.length]; per += Math.hypot(r[0] - q[0], r[1] - q[1]); }); return (4 * Math.PI * Math.abs(area(L))) / (per * per); };
  // a hole is kept only if it is roundish (pinch ring); thin slits between touching fingers fill in
  return loops.flatMap((L, i) => { const hole = i && inPoly(loops[0], L[0]); return hole && round(L) < 0.45 ? [] : [sgn(L, hole ? -1 : 1)]; });
}
const cap2 = (a, b, ra, rb) => ({ ax: a[0], ay: a[1], ex: b[0] - a[0], ey: b[1] - a[1], ll: (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1e-9, ra, rb });

// Construction method (techniques.md "Hands"): soft-box palm + thumb-pad oval + tapered finger chains, unioned into
// ONE silhouette, one cel shadow clipped to it, and a few inner lines (finger gaps, knuckle folds, thumb fold, crease).
function drawHand(ctx, side) {
  const { P, pal, k, skel, pose: p } = ctx;
  const B = handBasis(skel, p, side);
  const hs = FIG.now?.hand ?? 1, toBody = ([u, v, w]) => add(B.origin, add(add(mul(B.T, u * hs), mul(B.Y, v * hs)), mul(B.Z, w * hs)));
  const scr = (q) => ctx.toScreen(toBody(q));
  const J = resolvePose(p[`hand.${side}.pose`], p[`hand.${side}.pose.from`], p[`hand.${side}.mix`]);
  // figures: resting fingers stay a little apart, so all of them can be counted at video size
  const fig = !!FIG.now, flat = fig ? clamp(1 - J.f.reduce((s, g) => s + g[1], 0) / 100) : 0;
  if (fig) {
    J.spread = J.spread.map((v, i) => v * (1 - 0.3 * (1 - flat)) + [-6, -1, 7.5, 21][i] * flat);
    // a hand at rest: fingers close together, each a little more bent than the last, not a claw
    if (p[`hand.${side}.pose`] === "relaxed" && !p[`hand.${side}.pose.from`]) J.f = [[10, 17, 9], [15, 21, 11], [20, 25, 13], [25, 29, 15]].map((f) => f.slice());
  }
  const chains = fingerChains(J), W = wristFn(J);
  const cup = clamp(J.f.reduce((s, g) => s + g[0], 0) / (4 * 70));
  const wz = ctx.toScreen(B.origin)[2] + 0.8;
  const g = `hand${side}`;
  // palm: soft box (heel, thenar side, hypothenar edge, cupped as the fingers flex) up to the knuckle line
  const palm3 = [[-5.2, 0, 2.6], [5.4, 0, 2.6], [-5.2, 0, -2.6], [5.4, 0, -2.6], [7.6, 9, 2.4 + cup], [7.6, 9, -2.4 + cup], [-7.4, 12, 2.8 + 1.5 * cup], [-7.4, 12, -2.8 + 1.5 * cup]].map(sc).concat([
    ...chains.slice(0, 4).flatMap((ch) => [add(ch.pts[0], [0, 0, 3.2]), add(ch.pts[0], [0, 0, -3.2])])]);
  const palm = palm3.map((q, i) => scr(i >= 8 ? q : W(q)));
  const palmZ = palm.reduce((s, q) => s + q[2], 0) / palm.length;
  const facing = scr(W(sc([0, 8, 4])))[2] > scr(W(sc([0, 8, 0])))[2];
  // thumb pad: an ellipsoid on the palm side at the thumb root
  const pad3 = [];
  for (let a = 0; a < 360; a += 30) {
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG);
    pad3.push([4.4 + 3.1 * c, 6.2 + 5.2 * s, 2.2], [4.4 + 3.1 * c, 6.2, 2.2 + 1.6 * s], [4.4, 6.2 + 5.2 * c, 2.2 + 1.6 * s]);
  }
  const polys = [hull(palm.map((q) => [q[0], q[1]])), hull(pad3.map((q) => scr(W(sc(q)))).map((q) => [q[0], q[1]]))];
  const sp = chains.map((ch) => ch.pts.map(scr));
  const rads = chains.map((ch) => [1, 0.88, 0.76, 0.64].map((t) => ch.r * t * k * (fig ? hs * (1.32 - 0.26 * flat) : 1)));
  const caps = [];
  sp.forEach((s, i) => { for (let j = 0; j < 3; j++) caps.push(cap2(s[j], s[j + 1], rads[i][j], rads[i][j + 1])); });
  const loops = silhouette(polys, caps, 0.8 * k, 0.3 * 4 * k), path = (o = [0, 0]) => loops.map((L) => smoothClosed(L.map(([x, y]) => [x + o[0], y + o[1]]), 0.9)).join("");
  const sil = path();
  P.clip(`${g}.clip`, sil, "body");
  const items = [];
  // light from the upper left: the skin copy shifted toward it leaves one shadow band on the far side
  const sh = [-0.9 * k, -1.1 * k];
  const lit = path(sh);
  items.push(["palm", sil, { fill: pal.skinShadow }], ["skin", lit, { fill: pal.skin, clip: `${g}.clip` }]);
  const line = (name, pts) => items.push([name, smoothOpen(pts, 1), { stroke: pal.skinLine, sw: (FIG.now ? 1.1 : 0.55) * k, opacity: FIG.now ? 1 : 0.85, clip: `${g}.clip`, cap: "round" }]);
  // finger gaps between neighbours in the same state; spread fingers lose theirs to the clip.
  // Folded neighbours (fist) get a short curved knuckle-fold line around the middle joint, no circles.
  const folded = chains.slice(0, 4).map((ch) => ch.bend[1] >= 50);
  for (let i = 0; i < 3; i++) {
    const a = sp[i], b = sp[i + 1];
    if (folded[i] !== folded[i + 1]) continue;
    if (folded[i] && fig) line(chains[i].name, [mid(mid(a[0], a[1], 0.1), mid(b[0], b[1], 0.1)), mid(mid(a[0], a[1], 0.7), mid(b[0], b[1], 0.7)), mid(a[1], b[1]), mid(a[2], b[2])]);
    else if (folded[i]) line(chains[i].name, [mid(mid(a[0], a[1], 0.55), mid(b[0], b[1], 0.55)), mid(a[1], b[1]), mid(mid(a[1], a[2], 0.45), mid(b[1], b[2], 0.45))]);
    else line(chains[i].name, [mid(mid(a[0], a[1], 0.45), mid(b[0], b[1], 0.45)), mid(a[1], b[1]), mid(a[2], b[2]), mid(mid(a[2], a[3], 0.8), mid(b[2], b[3], 0.8))]);
  }
  // thumb: a thumb lying in front of the hand shows its own edge (open line, no root cap: it grows out of the
  // palm); otherwise one fold line where the thumb pad meets the palm
  const th = sp[4], thumbFront = (J.thumb.opp >= 0.5 || J.thumb.up > 0.5) && (th[2][2] + th[3][2]) / 2 > palmZ - 1;
  if (thumbFront) line("thumb", finger(th.slice(1), rads[4].slice(1)).slice(0, -3));
  else line("thumb", [-50, -20, 10, 40].map((a) => scr(W(sc([4.4 - 3.1 * Math.cos(a * DEG), 6.2 + 5.2 * Math.sin(a * DEG), facing ? 3.4 : -2])))));
  // one palm crease, palm side only
  if (facing && !folded.every(Boolean)) line("crease", [[-7, 13.5], [-3, 15], [1.5, 14.6], [5, 12.2]].map(([u, v]) => scr(W(sc([u, v, 2.9 + 1.2 * cup])))));
  items.push(["outline", sil, { stroke: pal.line, sw: 1.15 * k }]);
  items.forEach(([name, d, st], i) => P.path(`${g}.${name}`, d, { ...st, z: wz + (0.5 * i) / items.length, parent: "body" }));
}
