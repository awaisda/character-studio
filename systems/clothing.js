// Clothed body (school uniform): sweater vest, short-sleeve shirt + collar, ribbon tie, pleated skirt, knee socks, loafers.
// Torso silhouettes come from 3D cross-section ellipses, so the jacket reads correctly from any yaw.
import { add, mv, clamp, lerp, thin, rotY } from "../engine/math.js";
import { smoothClosed, smoothOpen, mixedClosed, capsule, circle, polyline, limb, tube } from "../engine/drawlist.js";
import { REST, SHAPE } from "./body.js";
import { TORSO0, SKIRT0, shapedVolumes } from "./volumes.js";
import { shoeShape } from "../parts/shoe.js";


export function sectionPts(ctx, y, a, b, w, extra = 0, n = 24, bf = b) {
  const { skel } = ctx, c = skel.U([0, y, 0], w), M = skel.rot(w), out = [];
  for (let i = 0; i < n; i++) {
    const f = (i / n) * Math.PI * 2, cf = Math.cos(f);
    out.push(ctx.toScreen(add(c, mv(M, [(a + extra) * Math.sin(f), 0, ((cf > 0 ? bf : b) + extra) * cf]))));
  }
  return out;
}
// left/right silhouette of stacked sections -> closed outline
function stackOutline(ctx, levels, extra, flare = () => 0) {
  const L = [], R = [];
  for (const [y, a, b, w = 0, bf = b] of levels) {
    const pts = sectionPts(ctx, y, a, b, w, extra + flare(y), 24, bf);
    let lo = pts[0], hi = pts[0];
    for (const q of pts) { if (q[0] < lo[0]) lo = q; if (q[0] > hi[0]) hi = q; }
    L.push([lo[0], lo[1]]); R.push([hi[0], hi[1]]);
  }
  return L.concat(R.reverse());
}
// point on the torso surface at angle f (0 = front centre) and height y
export function surf(ctx, y, f, extra = 0, tbl = TORSO) {
  let i = tbl.findIndex((l) => l[0] >= y);
  if (i <= 0) i = 1;
  const A = tbl[i - 1], B = tbl[i], u = clamp((y - A[0]) / (B[0] - A[0]));
  const cf = Math.cos(f), a = lerp(A[1], B[1], u) + extra, b = lerp(cf > 0 ? A[4] : A[2], cf > 0 ? B[4] : B[2], u) + extra, w = lerp(A[3], B[3], u);
  const { skel } = ctx;
  return ctx.toScreen(add(skel.U([0, y, 0], w), mv(skel.rot(w), [a * Math.sin(f), 0, b * Math.cos(f)])));
}
const xy = (q) => [q[0], q[1]];

function shadedLimb(ctx, name, a, b, c, ra, rb, rc, base, shade, z, sw = 1.5) {
  const { P, pal, k } = ctx;
  P.path(name, limb(xy(a), xy(b), xy(c), ra, rb, rc), { fill: shade, stroke: pal.line, sw: sw * k, z, parent: "body" });
  const o = [-0.24, -0.12], m = (q, r) => [q[0] + o[0] * r, q[1] + o[1] * r];
  P.path(`${name}.lit`, limb(m(a, ra), m(b, rb), m(c, rc), ra * 0.74, rb * 0.74, rc * 0.74), { fill: base, z: z + 0.001, parent: "body" });
}
// limb with an anatomical width profile: prof = [[t, r], ...], t 0..0.5 upper bone, 0.5..1 lower bone
function profilePts(a, b, c, prof, k) {
  const at = (t) => { const u = t < 0.5 ? t * 2 : (t - 0.5) * 2, p = t < 0.5 ? a : b, q = t < 0.5 ? b : c; return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)]; };
  return { pts: prof.map(([t]) => at(t)), radii: prof.map(([, r]) => r * k), at };
}
function shadedTube(ctx, name, a, b, c, prof, base, shade, z, sw = 1.2) {
  const { P, pal, k } = ctx, { pts, radii } = profilePts(a, b, c, prof, k);
  P.path(name, tube(pts, radii), { fill: shade, stroke: pal.line, sw: sw * k, z, parent: "body" });
  const o = [-0.24, -0.12];
  P.path(`${name}.lit`, tube(pts.map((q, i) => [q[0] + o[0] * radii[i], q[1] + o[1] * radii[i]]), radii.map((r) => r * 0.74)), { fill: base, z: z + 0.001, parent: "body" });
}
const LEG0 = [[0, 25], [0.1, 24.5], [0.2, 23], [0.38, 17], [0.47, 13.6], [0.52, 14], [0.58, 13.6], [0.68, 14.6], [0.8, 11.6], [0.92, 8.8], [1, 8.4]];
const ARM0 = [[0, 11.7], [0.25, 10.6], [0.45, 8.7], [0.5, 8.3], [0.6, 9.4], [0.72, 8.7], [0.9, 6.7], [1, 6.2]];

function shadedCapsule(ctx, name, a, b, ra, rb, base, shade, z, sw = 1.5) {
  const { P, pal, k } = ctx;
  P.path(name, capsule(xy(a), xy(b), ra, rb), { fill: shade, stroke: pal.line, sw: sw * k, z, parent: "body" });
  const o = [-0.24, -0.12];
  P.path(`${name}.lit`, capsule([a[0] + o[0] * ra, a[1] + o[1] * ra], [b[0] + o[0] * rb, b[1] + o[1] * rb], ra * 0.74, rb * 0.74), { fill: base, z: z + 0.001, parent: "body" });
}

const PLEATS = 28; // reference shows ~16 knife pleats on the front half
// shaped copies of the authored tables (see SHAPE in body.js), rebuilt at the start of every drawClothing
let TORSO = TORSO0, SKIRT = SKIRT0, KURTA, LEG_PROF = LEG0, ARM_PROF = ARM0;
function applyShapeTables() {
  const S = SHAPE, W = S.weight;
  ({ TORSO, SKIRT, KURTA } = shapedVolumes());
  // limbs grow slower than the multiplier: at the slider extremes full scaling made thighs wider than the hips
  const soft = (m) => 1 + (m - 1) * 0.6;
  LEG_PROF = LEG0.map(([t, r]) => [t, r * soft(W * (t < 0.47 ? S.thighs : 1))]);
  // adult arm: 15% fuller than the authored table (reference upper arm and forearm read thicker)
  ARM_PROF = ARM0.map(([t, r]) => [t, r * 1.15 * soft(W * S.arms)]);
}

// vest rows from the shaped torso: above the bust it follows the body; below, every radius is the running max
// (cloth hangs from the widest point, technique 6) plus a small flare, down to a hem extended HEM_DROP below the last torso row
const RIB_TOP = -322, HEM_DROP = 10, FLARE = 0.08;
// knit stands off the bust in front and falls flatter down the back (side view of the reference)
const FRONT = 1.12, BACK = 0.9, EASE_F = 12, EASE_B = 6;
function vestTable(breath) {
  const bust = TORSO.findIndex(([y]) => y >= -418), last = TORSO.at(-1)[0];
  let h = null;
  const rows = TORSO.map(([y, a, b, w, bf], i) => {
    if (y < -400) a *= breath;
    if (i < bust) return [y, a, b, w, bf];
    h = h ? [Math.max(h[0], a), Math.max(h[1], b), Math.max(h[2], bf)] : [a, b, bf];
    const t = clamp((y + 400) / (last + HEM_DROP + 400)), fl = 1 + FLARE * t;
    // side view: front falls softly from the bust toward the hips, back follows the body with a little ease (curves in at the waist)
    return [y, h[0] * fl, lerp(h[1] * BACK, b + EASE_B, Math.sqrt(t)), w, lerp(h[2] * FRONT, bf + EASE_F, 0.5 * t)];
  });
  const e = rows.at(-1);
  rows.push([last + HEM_DROP, ...e.slice(1)]);
  return rows;
}

export function drawClothing(ctx) {
  applyShapeTables();
  const { P, pal, k, skel, pose: p } = ctx;
  const front = mv(ctx.viewM, mv(skel.Mu, [0, 0, 1]))[2]; // how much the chest faces the camera
  const zT = ctx.toScreen(skel.waist)[2] - 3;
  const hem = ctx.phys?.hem ? ctx.phys.hem() : [0, 0, 0];
  const breath = 1 + 0.02 * p["body.breath"];
  const o = ctx.outfit ?? {}, hood = o.top === "hoodie", tee = o.top === "tshirt", kurta = o.top === "kurta", knit = !tee && !kurta && o.top !== "shirt";
  // knees coming forward (sit, jump tuck) carry the front of the skirt with them: it drapes over the thighs
  const kz = Math.max(skel.toRest(skel.kneeL)[2], skel.toRest(skel.kneeR)[2]);
  // seated (knees far forward): rows below the hips fold up onto the lap so the hem rests on the thighs, not below the seat
  const drape = clamp((kz - 10) / 30), seated = clamp((kz - 60) / 80);
  const draped = (tbl) => { const hemY = tbl[tbl.length - 1][0]; return tbl.map(([y, a, b, bf]) => [y > -300 ? -300 + (y + 300) * lerp(1, 0.45, seated) : y, a, b, y > -300 ? Math.max(bf, kz * lerp(0.55, 1, (y + 300) / (hemY + 300)) + 6) : bf]); };

  if (o.bottom === "pants" && kurta) { /* the kurta covers the seat */ } else if (o.bottom === "pants") {
    // trouser seat: waist-to-crotch rows of the skirt table, under the top; the legs (drawLeg) carry the trouser tubes
    const seat = stackOutline(ctx, SKIRT.slice(0, 3).map(([y, a, b, bf]) => [y, a, b, 0, bf]), 0);
    P.path("pants", smoothClosed(seat, 0.3), { fill: pal.skirtShadow, stroke: pal.line, sw: 1.5 * k, z: zT - 0.6, parent: "body" });
  } else {
  // pleated skirt (under the vest hem): shadow tone + lit inset, hem follows the hips with lag
  const sSm = lerp(0.2, 0.45, drape);
  SKIRT = draped(SKIRT);
  const sk = stackOutline(ctx, SKIRT.map(([y, a, b, bf]) => [y, a, b, 0, bf]), 0);
  const n = SKIRT.length;
  for (const i of [n - 1, n]) { sk[i][0] += hem[0] * k * 0.9 - 0.6 * p["body.lean"] * k; sk[i][1] += hem[1] * k * 0.4 + 0.1 * p["body.crouch"] * k * (1 - seated) + 4 * k * drape; }
  P.path("skirt", smoothClosed(sk, sSm), { fill: pal.skirtShadow, stroke: pal.line, sw: 1.5 * k, z: zT - 0.6, parent: "body" });
  const scx = sk.reduce((s, q) => s + q[0], 0) / sk.length;
  P.path("skirt.lit", smoothClosed(sk.map(([x, y], i) => [scx + (x - scx) * 0.8 - 3 * k, y - (i === n - 1 || i === n ? 2 * k : 0)]), sSm), { fill: pal.skirt, z: zT - 0.59, parent: "body" });
  // pleats: lines on the camera-facing half, every other panel in shadow; zig-zag hem
  const top = sectionPts(ctx, SKIRT[1][0], SKIRT[1][1], SKIRT[1][2], 0, 0, PLEATS, SKIRT[1][3]), bot = sectionPts(ctx, SKIRT[n - 1][0], SKIRT[n - 1][1], SKIRT[n - 1][2], 0, 0, PLEATS, SKIRT[n - 1][3]);
  const cz = ctx.toScreen(skel.U([0, SKIRT[n - 1][0], 0], 0))[2];
  const hemShift = [hem[0] * k * 0.9 - 0.6 * p["body.lean"] * k, hem[1] * k * 0.4 + 0.1 * p["body.crouch"] * k * (1 - seated)]; // hem trails the body lean
  const zmax = Math.max(...bot.map((q) => q[2])), face = (q) => clamp(((q[2] - cz) / Math.max(1e-3, zmax - cz)) * 1.6 - 0.4);
  // zig-zag only on pleats that face the camera: at the silhouette it would poke outside the skirt outline
  const B = bot.map((q, i) => [q[0] + hemShift[0], q[1] + hemShift[1] + (i % 2 ? 4.5 * k * face(q) : 0), q[2]]);
  for (let i = 0; i < PLEATS; i++) {
    const j = (i + 1) % PLEATS;
    if (B[i][2] < cz || B[j][2] < cz) continue;
    if (i % 2) P.path(`skirt.panel${i}`, smoothClosed([xy(top[i]), xy(top[j]), xy(B[j]), xy(B[i])], 0), { fill: pal.skirtShadow, z: zT - 0.58, parent: "body", opacity: 0.55 });
    P.path(`skirt.pleat${i}`, polyline([xy(top[i]), xy(B[i])]), { stroke: pal.skirtLine, sw: 0.9 * k, z: zT - 0.57, parent: "body" });
    if (o.skirtPattern === "plaid" && i % 4 === 0) P.path(`skirt.stripe${i}`, polyline([xy(top[i]), xy(B[i])]), { stroke: pal.skirtStripe, sw: 1.6 * k, z: zT - 0.575, parent: "body", opacity: 0.8 });
  }
  // plaid: two cross bands round the camera-facing half, riding down with the hem
  if (o.skirtPattern === "plaid") for (const t of [0.4, 0.75]) {
    const y = lerp(SKIRT[1][0], SKIRT[n - 1][0], t), sk5 = SKIRT.map(([y, a, b, bf]) => [y, a, b, 0, bf]);
    const band = [];
    for (let i = -8; i <= 8; i++) { const q = surf(ctx, y, (i / 8) * 1.45 * (front > 0 ? 1 : -1) + (front > 0 ? 0 : Math.PI), 0.3, sk5); band.push([q[0] + hemShift[0] * t, q[1] + hemShift[1] * t]); }
    P.path(`skirt.band${t}`, smoothOpen(band, 0.5), { stroke: pal.skirtStripe, sw: 2.2 * k, z: zT - 0.575, parent: "body", opacity: 0.8 });
  }


  // contact shadow of the vest hem on the skirt (ambient occlusion)
  if (knit) P.path("skirt.vestAO", smoothOpen(sectionPts(ctx, -284, SKIRT[1][1] * 0.98, SKIRT[1][2] * 0.98, 0, 0, 12, SKIRT[1][3] * 0.98).filter((q, i) => i < 7 || i > 11).map(xy), 0.5), { stroke: pal.skirtLine, sw: 3 * k, z: zT - 0.55, parent: "body", opacity: 0.35 });
  }
  // loose sweater vest: hangs straight from the bust (widest point) over waist and hips, flaring a little to a low rib hem
  const VEST = vestTable(breath);
  // rib band = the bottom of the hanging vest (derived from VEST, not hard-coded body rows), drawn a touch narrower at its lower edge
  const j = VEST.findIndex(([y]) => y > RIB_TOP), u = (RIB_TOP - VEST[j - 1][0]) / (VEST[j][0] - VEST[j - 1][0]);
  // top row interpolated at RIB_TOP so the band starts flush with the vest (no step out in side view)
  const ribTop = VEST[j].map((v, i) => (i ? lerp(VEST[j - 1][i], v, u) : RIB_TOP));
  // plain shirt (no knit top): same hanging body, tucked in at the rib line
  // a kurta is one piece from the shoulders to above the knee; its hem lags like the skirt's
  const long = kurta && [...VEST.filter(([y]) => y < -300), ...draped(KURTA).map(([y, a, b, bf]) => [y, a, b, 0, bf])];
  const vest = stackOutline(ctx, long || (knit || tee ? VEST : [...VEST.slice(0, j), ribTop]), 3);
  if (kurta) for (const i of [long.length - 1, long.length]) { vest[i][0] += hem[0] * k * 0.9 - 0.6 * p["body.lean"] * k; vest[i][1] += hem[1] * k * 0.4 + 4 * k * drape; }
  const [cloth, clothShadow] = knit || kurta ? [pal.vest, pal.vestShadow] : [pal.shirt, pal.shirtShadow];
  P.path("vest", smoothClosed(vest, 0.7), { fill: clothShadow, stroke: pal.line, sw: 1.6 * k, z: zT, parent: "body" });
  const cx = vest.reduce((s, q) => s + q[0], 0) / vest.length, cy = vest.reduce((s, q) => s + q[1], 0) / vest.length;
  P.path("vest.lit", smoothClosed(vest.map(([x, y]) => [cx + (x - cx) * 0.84 - 3 * k, cy + (y - cy) * 0.985 - 1 * k]), 0.7), { fill: cloth, z: zT + 0.01, parent: "body" });
  if (knit) {
  const rib = stackOutline(ctx, [ribTop, ...VEST.slice(j)].map(([y, a, b, w, f]) => { const t = (y - RIB_TOP) / (VEST.at(-1)[0] - RIB_TOP), m = 0.96 - 0.06 * t; const md = 0.88 - 0.1 * t * t; return [y, a * m, b * md, w, f * md]; }), 3.1);
  P.path("vest.rib", smoothClosed(rib, 0.5), { fill: pal.vest, stroke: pal.line, sw: 1.3 * k, z: zT + 0.02, parent: "body" });
  // soft vertical drape folds where the loose knit falls from the bust
  for (const f of [-0.55, -0.2, 0.3, 0.6]) {
    const g = f * (front > 0 ? 1 : -1) + (front > 0 ? 0 : Math.PI);
    P.path(`vest.drape${f}`, smoothOpen([xy(surf(ctx, -384, g, 3.3, VEST)), xy(surf(ctx, -352, g * 1.06, 3.3, VEST)), xy(surf(ctx, RIB_TOP - 2, g * 1.1, 3.3, VEST))], 0.6), { stroke: pal.vestLine, sw: 0.7 * k, z: zT + 0.016, parent: "body", opacity: 0.45 });
  }
  // dense rib lines (reference: knit every ~3% of the width) and a faint knit hatch on the vest body
  for (let i = -14; i <= 14; i++) {
    const f = (i / 14) * 1.4 * (front > 0 ? 1 : -1) + (front > 0 ? 0 : Math.PI);
    P.path(`vest.ribLine${i + 14}`, polyline([xy(surf(ctx, RIB_TOP + 3, f, 3.4, VEST)), xy(surf(ctx, VEST.at(-1)[0] - 3, f, 3.4, VEST))]), { stroke: pal.vestLine, sw: 0.5 * k, z: zT + 0.025, parent: "body", opacity: 0.55 });
  }
  if (!hood) for (let i = -9; i <= 9; i++) {
    const f = (i / 9) * 1.2 * (front > 0 ? 1 : -1) + (front > 0 ? 0 : Math.PI);
    P.path(`vest.knit${i + 9}`, polyline([xy(surf(ctx, -418, f, 3.1, VEST)), xy(surf(ctx, RIB_TOP - 4, f, 3.1, VEST))]), { stroke: pal.vestLine, sw: 0.4 * k, z: zT + 0.015, parent: "body", opacity: 0.22 });
  }
  }

  const rowsNow = long || VEST, arc = (y0, dip, w, out, from = 0) => Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1; return xy(surf(ctx, y0 + dip * (1 - u * u), u * w + from, out)); });
  if (tee || kurta) {
    // side seams and two soft folds, so the plain cloth does not read as a flat board
    for (const f of [-0.5, 0.42]) { const g = f + (front > 0 ? 0 : Math.PI), yb = rowsNow.at(-1)[0]; P.path(`cloth.fold${f}`, smoothOpen([-360, lerp(-360, yb, 0.5), yb - 8].map((y, i) => xy(surf(ctx, y, g * (1 + 0.06 * i), 3.2, rowsNow))), 0.6), { stroke: clothShadow, sw: 1.1 * k, z: zT + 0.016, parent: "body", opacity: 0.8 }); }
    if (front > 0.05) P.path("cloth.neck", smoothClosed([...arc(-448, 9, 0.9, 3.4), ...arc(-450, 0, 0.9, 1).reverse()], 0.5), { fill: pal.skinShadow, z: zT + 0.02, parent: "body" });
    if (tee && front > 0.05) P.path("tshirt.neckband", smoothOpen(arc(-449, 10, 1, 3.8), 0.8), { stroke: clothShadow, sw: 3.4 * k, z: zT + 0.03, parent: "body" });
    if (tee) P.path("tshirt.hem", smoothOpen(arc(VEST.at(-1)[0] - 5, 0, 1.45, 3.2, front > 0 ? 0 : Math.PI).map((q) => q), 0.8), { stroke: clothShadow, sw: 0.9 * k, z: zT + 0.03, parent: "body" });
    if (kurta) {
      const on = (y, f, out = 3.5) => xy(surf(ctx, y, f, out, rowsNow)), op = clamp((front - 0.12) * 3);
      if (front > 0.12) {
        P.path("kurta.placket", smoothClosed([on(-436, -0.07), on(-436, 0.07), on(-372, 0.07), on(-366, 0), on(-372, -0.07)], 0.1), { fill: cloth, stroke: pal.vestLine, sw: 0.9 * k, z: zT + 0.03, parent: "body", opacity: op });
        for (const y of [-426, -408, -390]) P.path(`kurta.button${y}`, circle(on(y, 0), 1.7 * k), { fill: pal.vestLine, z: zT + 0.04, parent: "body", opacity: op });
        for (const s of [-1, 1]) P.path(`kurta.collar${s > 0 ? "L" : "R"}`, smoothClosed([[-447, 1.5, 3], [-443, 0.9, 3.4], [-438, 0.12, 4], [-446, 0.1, 3.4], [-451, 0.8, 2.6], [-455, 1.5, 2]].map(([y, f, out]) => xy(surf(ctx, y, s * f, out))), 0.5), { fill: cloth, stroke: pal.line, sw: 1 * k, z: zT + 0.05, parent: "body", opacity: op });
      }
      for (const s of [-1, 1]) if (surf(ctx, -230, s * 1.5, 3, rowsNow)[2] > ctx.toScreen(skel.U([0, -230, 0], 0))[2] - 4) P.path(`kurta.slit${s > 0 ? "L" : "R"}`, polyline([xy(surf(ctx, -256, s * 1.5, 3.2, rowsNow)), xy(surf(ctx, rowsNow.at(-1)[0], s * 1.5, 3.2, rowsNow))]), { stroke: pal.vestLine, sw: 1.3 * k, z: zT + 0.03, parent: "body" });
    }
  }
  if (hood) {
    const W = SHAPE.weight, turned = front <= 0.12;
    // the hood hangs behind the neck as a soft bag: lumps beside the neck from the front, a rounded pouch from the back
    const bag = stackOutline(ctx, [[-463, 13, 15, 1, 2], [-457, 25, 23, 1, 1], [-447, 31, 30 * W, 1, -2], [-434, 31, 36 * W, 1, -8], [-421, 24, 37 * W, 1, -16], [-409, 11, 35 * W, 1, -24]], 1);
    P.path("hoodie.hood", smoothClosed(bag, 0.9), { fill: turned ? pal.vest : pal.vestShadow, stroke: pal.line, sw: 1.3 * k, z: turned ? zT + 0.2 : zT - 0.3, parent: "body" });
    if (front < -0.3) {
      const onBag = (u, y, b) => xy(ctx.toScreen(skel.U([u, y, -b * W], 1)));
      P.path("hoodie.hoodOpen", smoothClosed([onBag(-24, -456, 20), onBag(-13, -448, 29), onBag(0, -444, 32), onBag(13, -448, 29), onBag(24, -456, 20), onBag(12, -463, 18), onBag(0, -465, 16), onBag(-12, -463, 18)], 0.8), { fill: pal.vestLine, stroke: pal.line, sw: 0.9 * k, z: zT + 0.21, parent: "body" });
      P.path("hoodie.hoodSeam", smoothOpen([onBag(0, -443, 34), onBag(0.6, -428, 37), onBag(0, -411, 36)], 0.6), { stroke: pal.vestLine, sw: 0.9 * k, z: zT + 0.21, parent: "body" });
    }
    if (front > 0.12) {
      const on = (y, f, out = 3.8) => xy(surf(ctx, y, f, out, VEST));
      // neck opening with the two hood edges crossing at the throat
      P.path("hoodie.inner", smoothClosed([...arc(-449, 25, 1.05, 3.4), ...arc(-452, 0, 1.05, 1).reverse()], 0.5), { fill: pal.vestLine, z: zT + 0.021, parent: "body" });
      // the throat runs down into the opening, in front of the hood that hangs behind it
      const th = (u, y, f) => xy(ctx.toScreen(skel.U([u, y, f], 1)));
      P.path("neck.throat", smoothClosed([th(-9.6, -466, 8), th(-10.2, -455, 14), th(-9, -443, 20), th(0, -433, 24), th(9, -443, 20), th(10.2, -455, 14), th(9.6, -466, 8)], 0.7), { fill: pal.skin, z: zT + 0.022, parent: "body" });
      P.path("neck.throatShade", smoothClosed([th(-7.4, -470, 8), th(-7, -463, 10), th(0, -457, 14), th(7, -463, 10), th(7.4, -470, 8)], 0.5), { fill: pal.skinShadow, z: zT + 0.023, parent: "body" });
      for (const s of [1, -1]) {
        const c = [[-459, 2.0, 8], [-453, 1.45, 7], [-443, 0.95, 5.5], [-431, 0.42, 5], [-421, -0.06, 4.6]].map(([y, f, out]) => xy(surf(ctx, y, s * f, out)));
        P.path(`hoodie.edge${s > 0 ? "L" : "R"}`, tube(c, [3.2, 5, 5.8, 5.4, 3.2].map((r) => r * k)), { fill: s > 0 ? pal.vest : pal.vestShadow, stroke: pal.line, sw: 1.1 * k, z: zT + (s > 0 ? 0.055 : 0.05), parent: "body" });
        const st = [on(-421, s * 0.17, 6), on(-408, s * 0.2, 5.5), on(-393, s * 0.17, 5)];
        P.path(`hoodie.eyelet${s > 0 ? "L" : "R"}`, circle(st[0], 1.9 * k), { fill: pal.vestLine, z: zT + 0.058, parent: "body" });
        P.path(`hoodie.string${s > 0 ? "L" : "R"}`, smoothOpen(st, 0.6), { stroke: pal.shirt, sw: 2.6 * k, z: zT + 0.06, parent: "body" });
        P.path(`hoodie.stringEnd${s > 0 ? "L" : "R"}`, circle(st[2], 2 * k), { fill: pal.shirt, stroke: pal.vestLine, sw: 0.6 * k, z: zT + 0.061, parent: "body" });
      }
      P.path("hoodie.pocket", smoothClosed([on(-359, -0.42), on(-359, 0.42), on(-340, 0.74), on(-325, 0.78), on(-325, -0.78), on(-340, -0.74)], 0.12), { fill: pal.vest, stroke: pal.line, sw: 1.1 * k, z: zT + 0.03, parent: "body" });
      for (const s of [-1, 1]) P.path(`hoodie.pocketHem${s > 0 ? "L" : "R"}`, polyline([on(-358, s * 0.37), on(-340, s * 0.69), on(-328, s * 0.73)]), { stroke: pal.vestLine, sw: 0.8 * k, z: zT + 0.031, parent: "body" });
    }
  }
  if (front > 0.12 && !hood && !tee && !kurta) {
    const op = clamp((front - 0.12) * 3);
    // white shirt in a deep V neckline, ribbed V trim, collar points and a blue ribbon tie
    const V = [surf(ctx, -439, -0.75, 3.2), surf(ctx, -392, -0.06, 3.3), surf(ctx, -392, 0.06, 3.3), surf(ctx, -439, 0.75, 3.2)].map(xy);
    const hemY = VEST.at(-1)[0], open = (y, f) => xy(surf(ctx, y, f, 3.4, VEST));
    // cardigan: the V continues as an open front strip down to the hem
    if (o.top === "cardigan") V.splice(1, 2, open(-392, -0.13), open(hemY - 1, -0.13), open(hemY - 1, 0.13), open(-392, 0.13));
    if (knit) P.path("shirt", smoothClosed([...V, xy(surf(ctx, -449, 0, 2))], 0.25), { fill: pal.shirt, stroke: pal.line, sw: 1.1 * k, z: zT + 0.03, parent: "body", opacity: op });
    // buttons on the cardigan's left front edge; a button placket line on a plain shirt
    if (o.top === "cardigan") for (const y of [-384, -356, -328]) P.path(`cardigan.button${y}`, circle(open(y, 0.2), 2.2 * k), { fill: pal.vestLine, stroke: pal.line, sw: 0.6 * k, z: zT + 0.045, parent: "body", opacity: op });
    if (!knit) P.path("shirt.placket", polyline([open(-440, 0.04), open(RIB_TOP, 0.04)]), { stroke: pal.shirtShadow, sw: 0.9 * k, z: zT + 0.035, parent: "body", opacity: op });
    if (knit) P.path("shirt.shade", smoothClosed([V[0], xy(surf(ctx, -400, -0.1, 3.3)), xy(surf(ctx, -441, -0.4, 3.3))], 0.3), { fill: pal.shirtShadow, z: zT + 0.035, parent: "body", opacity: 0.7 * op });
    const trim = [surf(ctx, -439, -0.66, 3.6), surf(ctx, -394, 0, 3.6), surf(ctx, -439, 0.66, 3.6)].map(xy);
    if (o.top === "vest") P.path("vest.vTrim", smoothOpen(trim, 0.2), { stroke: pal.vestLine, sw: 1.0 * k, z: zT + 0.04, parent: "body", opacity: op });
    // soft fold lines under the bust (knit pulls across the chest)
    if (o.top === "vest") for (const s of [-1, 1]) P.path(`vest.fold${s > 0 ? "L" : "R"}`, smoothOpen([0.15, 0.4, 0.75].map((f) => xy(surf(ctx, -380 + f * 10, s * f, 3.7))), 0.6), { stroke: pal.vestLine, sw: 0.8 * k, z: zT + 0.04, parent: "body", opacity: 0.6 * op });
    for (const s of [-1, 1]) {
      const col = [surf(ctx, -447, s * 0.12, 4.5), surf(ctx, -445, s * 0.62, 4.2), surf(ctx, -429, s * 0.3, 4.8)].map(xy);
      P.path(`shirt.collar${s > 0 ? "L" : "R"}`, smoothClosed(col, 0.2), { fill: pal.shirt, stroke: pal.line, sw: 1.0 * k, z: zT + 0.05, parent: "body", opacity: op });
      // small ribbon bow a little below the chin, two long thin tails (reference); a big high bow touched the chin
      if (o.tie === false) continue;
      const loop = [surf(ctx, -436, 0, 6), surf(ctx, -445, s * 0.34, 6), surf(ctx, -428, s * 0.36, 6)].map(xy);
      P.path(`tie.loop${s > 0 ? "L" : "R"}`, smoothClosed(loop, 0.4), { fill: pal.tie, stroke: pal.line, sw: 0.9 * k, z: zT + 0.07, parent: "body", opacity: op });
      const tail = [surf(ctx, -435, s * 0.03, 6), surf(ctx, -414, s * 0.1, 5.5), surf(ctx, -410, s * 0.04, 5.5), surf(ctx, -433, 0, 6)].map(xy);
      P.path(`tie.tail${s > 0 ? "L" : "R"}`, smoothClosed(tail, 0.2), { fill: s > 0 ? pal.tieShadow : pal.tie, stroke: pal.line, sw: 0.9 * k, z: zT + 0.065, parent: "body", opacity: op });
    }
    if (o.tie !== false) P.path("tie", circle(xy(surf(ctx, -436, 0, 6.5)), 3.0 * k), { fill: pal.tieShadow, stroke: pal.line, sw: 0.9 * k, z: zT + 0.08, parent: "body", opacity: op });
  }
  // shirt collar band around the back and sides of the neck
  const ring = [];
  for (let i = 0; i <= 10; i++) ring.push(surf(ctx, -447, lerp(Math.PI * 0.55, Math.PI * 1.45, i / 10), 4.5));
  // seen from the front: above the vest, under the neck (head.js clamps the neck to zT + 0.025)
  const zc = front > 0 ? zT + 0.02 : ctx.toScreen(skel.neckBase)[2] + 1;
  // tapered ends: square ends showed as little boxes beside the neck
  const band = ring.map(xy).concat(ring.slice().reverse().map((q, i) => [q[0], q[1] - 4.5 * k * Math.sin((Math.PI * i) / 10)]));
  if ((front > -0.3 || ctx.spec.head.ears) && !hood && !tee) P.path("shirt.collarBand", smoothClosed(band, 0.4), { fill: kurta ? pal.vest : pal.shirt, stroke: pal.line, sw: 1.1 * k, z: zc, parent: "body" }); // hidden under the long hair from behind

  for (const s of ["L", "R"]) drawArm(ctx, s);
  for (const s of ["L", "R"]) drawLeg(ctx, s);
}

function drawArm(ctx, s) {
  const { P, pal, k, skel } = ctx;
  const sh = ctx.toScreen(skel[`shoulder${s}`]), el = ctx.toScreen(skel[`elbow${s}`]), wr = ctx.toScreen(skel[`wrist${s}`]);
  const z = (sh[2] + el[2] + wr[2]) / 3 + 0.5;
  const top = ctx.outfit?.top;
  if (top === "hoodie" || top === "kurta" || top === "cardigan") {
    // slim at the shoulder so it runs on from the body, roomy at the elbow, gathered (hoodie) or straight (kurta) at the wrist
    const ease = top === "cardigan" ? [[0, -4.5], [0.1, -1.5], [0.3, 2], [0.5, 3], [1, 3]] : top === "hoodie" ? [[0, -5], [0.1, -1.8], [0.3, 2], [0.5, 4], [0.72, 4.4], [0.86, 4.6], [0.9, 2.6], [1, 2.4]] : [[0, -5], [0.1, -1.8], [0.3, 1.6], [0.5, 3.4], [0.8, 4.4], [1, 5.4]];
    const r = (t) => { const i = Math.max(1, ARM_PROF.findIndex(([u]) => u >= t)), [a, b] = [ARM_PROF[i - 1], ARM_PROF[i]]; return lerp(a[1], b[1], (t - a[0]) / (b[0] - a[0])); };
    shadedTube(ctx, `arm${s}`, sh, el, wr, ease.map(([t, e]) => [t, r(t) + e]), pal.vest, pal.vestShadow, z);
    const { pts, radii } = profilePts(sh, el, wr, top === "cardigan" ? [[0.9, r(0.9) + 3], [0.97, r(0.97) + 3]] : top === "hoodie" ? [[0.885, r(0.885) + 3], [0.93, r(0.93) + 2.4], [0.97, r(0.97) + 2.3]] : [[0.95, r(0.95) + 4.8]], k), ax = el[0] - wr[0], ay = el[1] - wr[1], al = Math.hypot(ax, ay) || 1;
    pts.forEach((q, i) => P.path(`sleeve${s}.cuff${i}`, polyline([[q[0] - ay / al * radii[i], q[1] + ax / al * radii[i]], [q[0] + ay / al * radii[i], q[1] - ax / al * radii[i]]]), { stroke: pal.vestLine, sw: (i ? 0.7 : 1.1) * k, z: z + 0.01, parent: "body" }));
    return;
  }
  shadedTube(ctx, `arm${s}`, sh, el, wr, top === "tshirt" ? ARM_PROF.map(([t, r]) => [t, r - 5 * Math.max(0, 1 - t / 0.25)]) : ARM_PROF, pal.skin, pal.skinShadow, z);
  // short sleeve: round over the shoulder, flares open to a flat hem at 55% of the upper arm (reference hem)
  const se = [lerp(sh[0], el[0], 0.55), lerp(sh[1], el[1], 0.55)], dx = se[0] - sh[0], dy = se[1] - sh[1], L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, nx = -uy, ny = ux;
  const r0 = (ctx.outfit?.top === "tshirt" ? 11 : 13) * k * SHAPE.arms, r1 = 14 * k * SHAPE.arms, cap = []; // gentle flare: 15.5 read as a square box
  for (let i = 1; i < 6; i++) { const a = Math.PI * (i / 6); cap.push([sh[0] + (nx * Math.cos(a) - ux * Math.sin(a)) * r0, sh[1] + (ny * Math.cos(a) - uy * Math.sin(a)) * r0]); }
  // hem bows down in the middle (cloth hangs), sharp only at its two corners
  const sleeve = [[se[0] - nx * r1, se[1] - ny * r1], [sh[0] - nx * r0, sh[1] - ny * r0], ...cap.reverse(), [sh[0] + nx * r0, sh[1] + ny * r0], [se[0] + nx * r1, se[1] + ny * r1], [se[0] + ux * 3 * k, se[1] + uy * 3 * k]];
  P.path(`sleeve${s}`, mixedClosed(sleeve, [0, sleeve.length - 2]), { fill: pal.shirtShadow, stroke: pal.line, sw: 1.2 * k, z: z + 0.01, parent: "body" });
  const lit = sleeve.map(([x, y]) => [x - 0.2 * r0 + (sh[0] - x) * 0.18, y - 0.1 * r0 + (sh[1] - y) * 0.1]);
  P.path(`sleeve${s}.lit`, mixedClosed(lit, [0, lit.length - 2]), { fill: pal.shirt, z: z + 0.011, parent: "body" });
  // two soft fold creases rising from the hem (reference sleeves show cloth, not a flat box)
  for (const f of [-0.45, 0.3]) P.path(`sleeve${s}.fold${f > 0 ? 1 : 0}`, smoothOpen([[se[0] + nx * r1 * f, se[1] + ny * r1 * f], [se[0] + nx * r1 * f * 0.8 - ux * 6 * k, se[1] + ny * r1 * f * 0.8 - uy * 6 * k]], 0.5), { stroke: pal.shirtShadow, sw: 0.7 * k, z: z + 0.012, parent: "body" });
  P.path(`sleeve${s}.hem`, smoothOpen([[se[0] - nx * r1 * 0.9 - ux * 3 * k, se[1] - ny * r1 * 0.9 - uy * 3 * k], [se[0] - ux * 2.5 * k, se[1] - uy * 2.5 * k], [se[0] + nx * r1 * 0.9 - ux * 3 * k, se[1] + ny * r1 * 0.9 - uy * 3 * k]], 0.5), { stroke: pal.shirtShadow, sw: 0.9 * k, z: z + 0.012, parent: "body" });
}

function drawLeg(ctx, s) {
  const { P, pal, k, skel, pose: p } = ctx;
  const hip = ctx.toScreen(skel[`hip${s}`]), kn = ctx.toScreen(skel[`knee${s}`]), an = ctx.toScreen(skel[`ankle${s}`]);
  // legs always sit under the skirt and vest, even when the knees come toward the camera
  const zl = (hip[2] + kn[2] + an[2]) / 3, z = Math.min(zl - 30, ctx.toScreen(skel.waist)[2] - 3.7) + zl * 1e-4; // tiny term keeps near/far leg order when clamped
  // fuller thigh (reference): +15% at the hip easing to 0 at the knee, calf left to the sock
  const prof = LEG_PROF.map(([t, r]) => [t, r * (1 + 0.15 * Math.max(0, 1 - t / 0.5))]);
  const o = ctx.outfit ?? {};
  // straight trousers: thigh plus ease, never narrower than the hem below the knee; they cover the socks
  if (o.bottom === "pants") {
    // the hem ends on the shoe: the tube's round end at the ankle itself came out under the sole
    const hemAt = [lerp(an[0], kn[0], 0.07), lerp(an[1], kn[1], 0.07), an[2]];
    shadedTube(ctx, `leg${s}`, hip, kn, hemAt, prof.map(([t, r]) => [t, Math.max(r + 2.5, 15)]), pal.skirt, pal.skirtShadow, z);
  }
  else {
  shadedTube(ctx, `leg${s}`, hip, kn, an, prof, pal.skin, pal.skinShadow, z);
  // kneecap: short curve under the knee + a soft line along the inner thigh
  const { at } = profilePts(hip, kn, an, prof, k), kdx = an[0] - kn[0], kdy = an[1] - kn[1], kl = Math.hypot(kdx, kdy) || 1, knx = -kdy / kl, kny = kdx / kl;
  const kc = at(0.53), off = (q, r) => [q[0] + knx * r * k, q[1] + kny * r * k];
  P.path(`leg${s}.knee`, smoothOpen([off(at(0.505), -5), off(kc, -2), off(at(0.515), 2)], 0.6), { stroke: pal.skinLine, sw: 0.8 * k, z: z + 0.003, parent: "body", opacity: 0.45 }); // one soft stroke under the kneecap
  // knee-high socks: from just below the knee to the ankle; ankle socks: [start, bulge, top width, bulge width, rib width]
  const [t0, t1, w0, w1, w2] = o.socks === "ankle" ? [0.8, 0.9, 10, 9.6, 9.8] : [0.06, 0.32, 12.6, 13.6, 12.4];
  const s0 = [lerp(kn[0], an[0], t0), lerp(kn[1], an[1], t0)], c1 = [lerp(kn[0], an[0], t1), lerp(kn[1], an[1], t1)];
  const dx = an[0] - s0[0], dy = an[1] - s0[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const side = (q, r, sg) => [q[0] + nx * r * sg, q[1] + ny * r * sg];
  // flat top edge, calf bulge, rounded at the ankle (hidden in the shoe)
  const W = SHAPE.weight, sock = [side(s0, w0 * k * W, 1), side(c1, w1 * k * W, 1), side(an, 8.8 * k, 1), [an[0] + dx / L * 6 * k, an[1] + dy / L * 6 * k], side(an, 8.8 * k, -1), side(c1, w1 * k * W, -1), side(s0, w0 * k * W, -1)];
  P.path(`sock${s}`, mixedClosed(sock, [0, 6]), { fill: pal.socks, stroke: pal.line, sw: 1.2 * k, z: z + 0.01, parent: "body" });
  P.path(`sock${s}.lit`, smoothOpen([side(s0, 7 * k, -1), side(c1, 8 * k, -1), side(an, 4 * k, -1)], 0.6), { stroke: pal.socksLight, sw: 3 * k, z: z + 0.012, parent: "body", opacity: 0.55 }); // soft sheen on the lit (left) side
  // ribbed cuff: two thin rib lines under the flat top edge
  for (const t of [0.025, 0.06]) { const q = [lerp(s0[0], c1[0], t * 5), lerp(s0[1], c1[1], t * 5)]; P.path(`sock${s}.rib${t}`, polyline([side(q, w2 * k * W, 1), side(q, w2 * k * W, -1)]), { stroke: pal.socksShadow, sw: 0.8 * k, z: z + 0.013, parent: "body", opacity: 0.8 }); }
  }
  drawShoe(ctx, s);
}

/** Shoe with sole, laces or strap; len = its length in body units. */
export function drawShoe(ctx, s, SL = 80) {
  const { P, pal, k, skel, pose: p } = ctx, o = ctx.outfit ?? {};
  // slim school loafer: section model in parts/shoe.js (profile + footprint), rotated with the foot (turn-out, pitch),
  // outline traced once; sole band, welt, saddle strap and collar opening are inner shapes on top
  const sneaker = o.shoes === "sneakers", SH = { shoes: pal.shoe ?? "#4A2E1F", sole: pal.shoeSole ?? "#2A1A12", welt: sneaker ? pal.line : "#8A6048", lit: sneaker ? "#FFFFFF" : "#7A5240", inside: "#1A100B" };
  const A = skel[`ankle${s}`], pitch = p[`foot.${s}.pitch`] * Math.PI / 180, m = s === "L" ? 1 : -1, R = rotY(m * (s === "L" ? 15 : 12));
  // shoe length ~1.1 head heights; the ankle is 12 above the ground
  const fp = (x, h, zz) => {
    x *= SL * m; zz *= SL; const y = 12 - h * SL, c = Math.cos(pitch), sn = Math.sin(pitch);
    return ctx.toScreen(add(A, mv(R, [x, y * c - zz * sn, y * sn + zz * c])));
  };
  const S = shoeShape(fp, o.shoes), zf = S.zmax - 30 + 0.05, sm = (q) => smoothClosed(thin(q, 0.8 * k * k), 1);
  const outline = sm(S.outline);
  P.path(`shoe${s}`, outline, { fill: SH.shoes, z: zf, parent: "body" });
  P.path(`shoe${s}.sole`, sm(S.sole), { fill: SH.sole, z: zf + 0.01, parent: "body" });
  for (const [i, r] of S.welt.entries()) P.path(`shoe${s}.welt${i}`, smoothOpen(r, 0.6), { stroke: SH.welt, sw: 0.7 * k, z: zf + 0.012, parent: "body", opacity: 0.85 });
  for (const [i, r] of S.ridge.entries()) P.path(`shoe${s}.lit${i}`, smoothOpen(r, 0.6), { stroke: SH.lit, sw: 3 * k, z: zf + 0.013, parent: "body", opacity: 0.35 });
  for (const [i, r] of S.strap.entries()) P.path(`shoe${s}.strap${i}`, smoothOpen(r, 0.6), { stroke: pal.line, sw: 0.7 * k, z: zf + 0.014, parent: "body", opacity: 0.8 });
  if (S.laces.length) P.path(`shoe${s}.laces`, S.laces.map((r) => polyline(r)).join(""), { stroke: SH.sole, sw: 2.2 * k, z: zf + 0.018, parent: "body" });
  // collar opening: dark inside, the sock goes down into it (sock stub clipped to the opening)
  const col = smoothClosed(S.collar, 0.8), aT = ctx.toScreen(add(A, [0, -8, 0])), dn = ctx.toScreen(add(A, [0, 10, 0]));
  P.path(`shoe${s}.collar`, col, { fill: SH.inside, z: zf + 0.015, parent: "body" });
  P.clip(`shoe${s}.collarClip`, col, "body");
  P.path(`shoe${s}.sockIn`, capsule(xy(aT), xy(dn), 8.8 * k, 8.4 * k), { fill: ["pants", "shalwar"].includes(o.bottom) ? pal.skirtShadow : pal.socks, z: zf + 0.016, parent: "body", clip: `shoe${s}.collarClip` });
  // one outline over everything
  P.path(`shoe${s}.line`, outline, { stroke: pal.line, sw: 1.2 * k, z: zf + 0.02, parent: "body" });
}
