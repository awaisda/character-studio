// Layered anime hair: back mass + back locks, crown cap, front bangs, framing side locks, loose strands,
// shine band, hair clip. Locks are 3D centerlines (head-local), so every view is the same hairstyle.
import { add, mul, clamp, hull, thin, noise1, DEG } from "../engine/math.js";
import { smoothClosed, ribbon, ribbonPts, mixedClosed, smoothOpen, polygon } from "../engine/drawlist.js";
import { pushOutSphere } from "../engine/physics.js";
import { surfaceFrame, headSpace, mapPts } from "./frame.js";
import { hairChains } from "../parts/head.js";

const HC = [0, -8, -3], RH = 49.5; // a little over the skull (r 47); the crown gets extra lift in CAP
export const sph = (az, el, r = RH) => [HC[0] + r * Math.cos(el * DEG) * Math.sin(az * DEG), HC[1] - r * Math.sin(el * DEG), HC[2] + r * Math.cos(el * DEG) * Math.cos(az * DEG)];
const lerpPt = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

// ---- lock definitions (built once) ----
function bang(tipAz, tipEl, rootW, sweep) {
  rootW *= 1.25; // wide enough to overlap neighbours near the roots
  const rootAz = 12 + (tipAz - 12) * 0.25, pts = [];
  for (let i = 0; i < 6; i++) {
    const s = i / 5, az = rootAz + (tipAz - rootAz) * s ** 0.85 + sweep * Math.sin(Math.PI * s);
    const el = 60 + (tipEl - 60) * s ** 1.1;
    pts.push(sph(az, el, RH + 1.0 + 1.0 * Math.sin(Math.PI * s) - 0.4 * s)); // lies on the skull: a bigger arch made horns at the crown
  }
  return { pts, w: [rootW, rootW * 1.25, rootW * 1.25, rootW * 0.95, rootW * 0.5, 0] };
}
const BANGS = [
  // straight bangs to the brows, lightly separated (reference: long straight hair look)
  bang(-62, -2, 5.6, -1), bang(-43, -8, 6.2, -1), bang(-24, -10, 6.6, 0), bang(-7, -11, 5.8, 0),
  bang(9, -10, 5.6, 0), bang(27, -11, 6.4, 1), bang(46, -8, 6.0, 1), bang(64, -2, 5.2, 1),
];
function sideLock(m) {
  // hangs in front of the ear, beside the cheek
  // long front lock: beside the cheek, over the shoulder, down to the chest
  const pts = [sph(m * 70, 32, RH + 1), sph(m * 80, 8, RH + 2), sph(m * 82, -20, RH + 3), [m * 47, 40, 9], [m * 46, 80, 14], [m * 42, 125, 20], [m * 38, 165, 20], [m * 35, 190, 18]];
  return { pts, w: [5.5, 7.5, 8.6, 8.4, 8.2, 7.4, 5, 0] };
}
const SIDE = { R: sideLock(-1), L: sideLock(1) };
const BACK = [];
for (let i = 0; i < 13; i++) {
  const az = 72 + (i * (360 - 144)) / 12, flare = 34 + 2 * Math.sin(i * 1.7);
  const tipY = 210 + 22 * Math.sin(i * 2.3); // uneven ends, like the reference's split tips
  const at = (r, y) => [HC[0] + Math.sin(az * DEG) * r, y, HC[2] + Math.cos(az * DEG) * r];
  // long straight hair: falls past the shoulders onto the back, straight down to the waist
  const behind = (r, y, dz) => [Math.sin(az * DEG) * r, y, -24 + Math.cos(az * DEG) * dz];
  // tapers toward the waist (reference) instead of falling as a straight block
  const pts = [sph(az, 45, RH - 2), sph(az, 18, RH + 1.5), sph(az, -16, RH + 2), at(flare + 1, 40), behind(flare - 2, 95, 24), behind(flare - 7, 150, 20), behind(flare - 13, tipY - 25, 17), behind(flare - 17, tipY, 15)];
  BACK.push({ az, pts, w: [4, 12, 15, 14, 13.5, 12.5, 8, 0] }); // thin root tucked under the cap: a wide one stuck up as bumps
}
const STRANDS = [
  { name: "strandR", pts: [sph(-56, 22, RH + 2), sph(-60, -2, RH + 4), [-41, 30, 30], [-37, 44, 31]], w: [1.6, 1.4, 1.0, 0] },
  { name: "strandL", pts: [sph(54, 24, RH + 2), sph(58, 0, RH + 4), [40, 26, 30], [38, 38, 30]], w: [1.5, 1.3, 0.9, 0] },
];
// crown cap: upper hair volume, cut at the front hairline
const CAP = [];
for (let el = -10; el <= 90; el += 10) for (let az = 0; az < 360; az += 15) {
  // convex hull: only the back may reach low, or the cap's lower edge becomes a chord across the face
  if (el < 18) continue; // back of the skull below this is covered by the back locks
  CAP.push(sph(az, el, RH + (el >= 60 ? 3.5 : el >= 40 ? 1.8 : 0))); // crown volume: the reference dome sits above the skull
}
const BACKMASS = [];
for (let az = 60; az <= 300; az += 12) {
  for (const el of [70, 40, 10, -20]) BACKMASS.push(sph(az, el, RH + 1));
  BACKMASS.push([Math.sin(az * DEG) * 44, 58, HC[2] + Math.cos(az * DEG) * 44]);
  for (const y of [120, 200]) BACKMASS.push([Math.sin(az * DEG) * 34, y, -24 + Math.cos(az * DEG) * 17]);
}
export const HAIR_LOCKS = [...BANGS.map((_, i) => `bang${i}`), "sideR", "sideL", ...BACK.map((_, i) => `back${i}`), ...STRANDS.map((s) => s.name)];

/** Head-local points of the drawn hair's physics chains (parts/head.js hairChains), named "<chain>.<index>", root first. */
export function lockRoots() {
  const r = {}, ch = hairChains();
  // part space is head-local shifted up 6 (part origin = eye line)
  for (const n in ch) ch[n].forEach(([x, y, z], j) => (r[`${n}.${j}`] = [x, y + 6, z]));
  return r;
}
// chain response: the long heavy curtain lags and swings most, side locks less, short bangs stay crisp
export const LOCK_PHYS = (name) => (name.startsWith("curtain") ? { k: 360, kTip: 40, damp: 0.13, hang: 0.7, wind: 1, maxOffset: 22 } : name.startsWith("side") ? { k: 260, kTip: 40, damp: 0.13, hang: 0.5, wind: 0.8, maxOffset: 25 } : name.startsWith("tail") ? { k: 300, kTip: 48, damp: 0.09, hang: 0.55, wind: 1, maxOffset: 34 } : { k: 500, kTip: 150, damp: 0.18, hang: 0.15, wind: 0.25, maxOffset: 8 });
/** Body spheres the hair collides with (body-local): shoulders, chest, upper back. */
export const hairColliders = (skel) => [[skel.shoulderL, 15], [skel.shoulderR, 15], [skel.chest, 27], [add(skel.chest, [0, 18, -10]), 24]];

export function drawHair(ctx) {
  const { pose: p, P, pal, k, skel, time = 0 } = ctx, hs = headSpace(ctx);
  const lag = ctx.phys?.hair || (() => [0, 0, 0]);
  const wind = p["hair.wind"];
  const colliders = [[skel.shoulderL, 15], [skel.shoulderR, 15], [skel.chest, 27]];
  // head-local centerline -> body-local with lag/wind/idle sway, collision, then screen
  const place = (name, pts, i0 = 0) => {
    const off = lag(name), seed = name.length * 31 + i0;
    return pts.map((hp, i) => {
      const s = (i / (pts.length - 1)) ** 1.5;
      let b = hs.toBody(hp);
      const sway = 0.7 * noise1(seed, time * 0.5) + wind * 7 * noise1(seed + 5, time * 1.3 + i * 0.2);
      b = add(b, mul([off[0] + sway, off[1] + Math.abs(sway) * 0.15, off[2] + wind * 2 * noise1(seed + 9, time)], s));
      if (i > 1) for (const [c, r] of colliders) b = pushOutSphere(b, c, r);
      const sc = ctx.toScreen(b);
      return [sc[0], sc[1], sc[2]];
    });
  };
  const zc = hs.toScreen([0, 0, 0])[2];
  // back hair sits behind the face/torso when the face looks at the camera, over the skull otherwise
  const front = hs.facing([0, 0, 1]);
  // facing the camera the back hair must stay behind the torso even when the body leans and the head comes forward
  const zBack = front > 0.3 ? Math.min(hs.toScreen([0, 30, -32])[2], ctx.toScreen(ctx.skel.waist)[2] - 8) : zc + 3; // above the neck from behind

  // inner strand line along a lock (model-sheet hair texture), fading toward the tip
  const strand = (name, c, off, z) => c.length > 3 && P.path(name, smoothOpen(c.slice(1, -1).map(([x, y], j, arr) => [x + off * (1 - j / arr.length), y]), 0.8), { stroke: pal.hairLine, sw: 0.54 * k, z, parent: "hair", opacity: 0.45 }); // faint: reference hair has few inner lines
  // back mass + back locks (inner side of the hair: shadow colour)
  const bm = thin(hull(BACKMASS.map((q) => { const s = hs.toScreen(q); return [s[0], s[1]]; })), 2 * k);
  // one full mass (reference): the locks on top are only strand shading, not separate outlined "threads"
  P.path("hair.back.mass", smoothClosed(bm, 0.8), { fill: pal.hair, stroke: pal.hairLine, sw: 1.0 * k, z: zBack - 0.1, parent: "hair" });
  BACK.forEach((L, i) => {
    const c = place(`back${i}`, L.pts, i);
    P.path(`hair.back.${i}`, ribbon(c, L.w.map((w) => w * 0.75 * k)), { fill: i % 3 ? pal.hair : pal.hairShadow, stroke: pal.hairLine, sw: 0.35 * k, z: zBack + i * 0.001, parent: "hair" });
    strand(`hair.back.${i}.strand`, c, L.w[1] * 0.22 * k * (i % 2 ? 1 : -1), zBack + i * 0.001 + 0.0005);
  });

  // crown cap above the face
  const cap = thin(hull(CAP.map((q) => { const s = hs.toScreen(q); return [s[0], s[1]]; })), 2 * k);
  P.path("hair.cap", smoothClosed(cap, 0.85), { fill: pal.hair, z: zc + 0.5, parent: "hair" });
  let li = 0, lm = 0;
  cap.forEach((q, i) => { const r = cap[(i + 1) % cap.length], d = Math.hypot(r[0] - q[0], r[1] - q[1]); if (d > lm) { lm = d; li = i; } });
  const capLine = cap.slice(li + 1).concat(cap.slice(0, li + 1));
  P.path("hair.cap.line", smoothOpen(capLine, 0.85), { stroke: pal.hairLine, sw: 1.01 * k, z: zc + 0.5, parent: "hair" });
  // side hair over the temples, in front of the ears
  for (const m of [-1, 1]) {
    const pts = [];
    for (let az = 62; az <= 118; az += 8) for (const el of [42, 25, 8, -10, -24]) pts.push(sph(m * az, el, RH + 1));
    const sm = thin(hull(pts.map((q) => { const s = hs.toScreen(q); return [s[0], s[1]]; })), 2 * k);
    const zs = hs.toScreen([m * 51, -5, 4])[2];
    P.path(`hair.temple${m > 0 ? "L" : "R"}`, smoothClosed(sm, 0.85), { fill: pal.hair, stroke: pal.hairLine, sw: 0.86 * k, z: zs > 0 ? zc + 0.52 : zc - 0.2, parent: "hair" });
  }

  // forehead shadow under the bangs
  const zBang = hs.toScreen([0, -20, 46])[2] + 8;
  BANGS.forEach((L, i) => {
    const c = place(`bang${i}`, L.pts, i);
    const sh = c.map(([x, y]) => [x + 1.2 * k, y + 3.2 * k]);
    // shadow on the forehead: only where the face is visible (from behind it showed as skin past the hair)
    if (front > -0.1) P.path(`hair.bangShadow.${i}`, ribbon(sh, L.w.map((w) => w * 0.9 * k)), { fill: pal.skinShadow, z: zc + 0.3, parent: "hair", opacity: 0.9 });
    P.path(`hair.bang.${i}`, ribbon(c, L.w.map((w) => w * k)), { fill: pal.hair, stroke: pal.hairLine, sw: 0.9 * k, z: zBang + i * 0.01, parent: "hair" });
    if (i % 2 === 0) strand(`hair.bang.${i}.strand`, c, L.w[0] * 0.18 * k, zBang + i * 0.01 + 0.006);
    const inner = c.slice(1).map(([x, y]) => [x + 0.9 * k, y]);
    P.path(`hair.bangShade.${i}`, ribbon(inner, L.w.slice(1).map((w) => w * 0.38 * k)), { fill: pal.hairShadow, z: zBang + i * 0.01 + 0.005, parent: "hair", opacity: 0.8 });
  });

  // framing side locks + clip on the left lock
  for (const side of ["R", "L"]) {
    const L = SIDE[side], c = place(`side${side}`, L.pts);
    const z = c[2][2] + 2;
    // in profile the near lock hangs over the cheek and hides the face: thin it as that side turns to the camera
    const near = hs.facing([side === "L" ? 1 : -1, 0, 0.3]), th = 1 - 0.65 * Math.min(1, Math.max(0, (near - 0.55) / 0.3));
    P.path(`hair.side${side}`, ribbon(c, L.w.map((w) => w * k * th)), { fill: pal.hair, stroke: pal.hairLine, sw: 0.9 * k, z, parent: "hair" });
    strand(`hair.side${side}.strand`, c, (side === "R" ? -1 : 1) * L.w[1] * 0.2 * k, z + 0.02);
    P.path(`hair.side${side}.shade`, ribbon(c.slice(1).map(([x, y]) => [x + (side === "R" ? 1.4 : -1.4) * k, y + k]), L.w.slice(1).map((w) => w * 0.35 * k * th)), { fill: pal.hairShadow, z: z + 0.01, parent: "hair", opacity: 0.75 });
  }
  for (const S of STRANDS) {
    const c = place(S.name, S.pts);
    P.path(`hair.${S.name}`, ribbon(c, S.w.map((w) => w * k)), { fill: pal.hair, stroke: pal.hairLine, sw: 0.65 * k, z: S.name === "ahoge" ? zc + 0.6 : c[1][2] + 3, parent: "hair" });
  }

  // shine band ("angel ring") on the lit, camera-facing part of the crown
  for (let j = 0; j < 9; j++) {
    const az = -50 + j * 12.5, el = 40 + 2 * Math.sin(j * 1.3);
    const tri = [sph(az - 2.6, el + 4, RH + 2.4), sph(az + 2.2, el + 3, RH + 2.4), sph(az + 0.8, el - 9 - (j % 3) * 2.5, RH + 2.4)];
    const vis = hs.facing(mul([Math.sin(az * DEG), -0.6, Math.cos(az * DEG)], 1));
    if (vis < 0.2) continue;
    P.path(`hair.shine.${j}`, smoothClosed(tri.map((q) => hs.toScreen(q)).map(([x, y]) => [x, y]), 0.35), { fill: pal.hairHighlight, z: zBang + 0.5, parent: "hair", opacity: clamp((vis - 0.2) * 2.5) });
  }
}

function drawClip(ctx, hs, sideC, z) {
  const { P, pal, k } = ctx;
  const fr = surfaceFrame(sph(58, 22, RH + 3), [0.85, 0.35, 0.55]);
  if (hs.facing(fr.n) < 0) return;
  const rect = [[-5, -1.8], [5, -1.8], [5.6, 0], [5, 1.8], [-5, 1.8], [-5.6, 0]];
  const rot = (pts, a) => pts.map(([u, v]) => [u * Math.cos(a) - v * Math.sin(a), u * Math.sin(a) + v * Math.cos(a)]);
  P.path("hair.clip", smoothClosed(mapPts(hs, fr, rot(rect, -0.5)), 0.4), { fill: pal.accent, stroke: pal.hairLine, sw: 0.65 * k, z: z + 8, parent: "hair" });
  P.path("hair.clip.shine", smoothOpen(mapPts(hs, fr, rot([[-3.6, -0.7], [2.5, -0.7]], -0.5))), { stroke: pal.accentLight, sw: 0.8 * k, z: z + 8.01, parent: "hair" });
  void sideC;
}
