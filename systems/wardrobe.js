// Clothed body of a figure (spec.figure): every garment is built from the figure's own torso and limb rows, so one cut fits
// woman, man and child. Colours: top = vest*, layer over it = tie*, trousers / shorts / shalwar = skirt*, trims = shirt*.
import { add, mv, clamp, lerp } from "../engine/math.js";
import { smoothClosed, smoothOpen, mixedClosed, circle, ribbon } from "../engine/drawlist.js";
import { SHAPE } from "./body.js";
import { FIG, figureTorso, figureLimb, smoothRow } from "./figure.js";
import { sectionPts, surf as surfAt, drawShoe } from "./clothing.js";

export const FIGURE_OUTFIT = { top: "tshirt", over: "none", bottom: "pants", sleeves: "short", pattern: "plain", scarf: false, socks: "ankle", shoes: "sneakers" };
const HEM = { tshirt: -290, shirt: -284, kurta: -192, frock: -212 }, FLARE = { tshirt: 0, shirt: 2, kurta: 9, frock: 34 };
/** How far the widest hem stands off the hips: hands at rest stay outside it. */
export const hemWidth = (outfit) => ({ kurta: 9, frock: 24 })[outfit?.top] ?? 4;

/** Point on the cloth; a point that has turned away stops at the silhouette, so collars and openings never fold back over the figure. */
let turned = 0;
const surf = (ctx, y, f, out, tbl) => { const a = f + turned, w = Math.atan2(Math.sin(a), Math.cos(a)); return surfAt(ctx, y, Math.max(-1.5, Math.min(1.5, w)) - turned, out, tbl); };
const xy = (q) => [q[0], q[1]], mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];

/** Cloth rows over the torso: ease off the skin, hang = 0 follows the waist .. 1 falls straight from the widest row above. */
function clothRows(T, { hem, ease, hang, flare = 0, from = -458, drape = 0 }) {
  const rows = [], m = [0, 0, 0];
  for (let y = from; y < hem + 5; y += 6) {
    y = Math.min(y, hem);
    const [, a, b, w, bf] = smoothRow(T, Math.min(y, -292)), e = ease * clamp((y + 458) / 24), f = flare * clamp((y + (flare > 20 ? 345 : 300)) / (hem + (flare > 20 ? 345 : 300)));
    [a, b, bf].forEach((v, i) => { if (y > -420) m[i] = Math.max(m[i], v); });
    const h = flare > 20 ? hang : lerp(hang, 1, clamp((y + 350) / 40)), on = (v, i) => lerp(v, Math.max(v, m[i]), h) + e + f;
    rows.push([y, on(a, 0), on(b, 1), w, Math.max(on(bf, 2), y > -300 ? drape * clamp((y + 300) / 60) : 0)]);
    if (y === hem) break;
  }
  return rows;
}

/** Silhouette of cloth rows as one closed shape with a shade down the side away from the light. Returns its edges. */
function sheath(ctx, name, rows, { fill, shade, z, drop = 3, wave = 0, shift = [0, 0], line = true, lit = 0.8 }) {
  const { P, pal, k } = ctx, L = [], R = [], last = rows.at(-1)[0];
  for (const [y, a, b, w, bf] of rows) {
    const pts = sectionPts(ctx, y, a, b, w, 0, 28, bf), u = clamp((y + 310) / Math.max(1, last + 310)) ** 1.5;
    let lo = pts[0], hi = pts[0];
    for (const q of pts) { if (q[0] < lo[0]) lo = q; if (q[0] > hi[0]) hi = q; }
    L.push([lo[0] + shift[0] * u, lo[1] + shift[1] * u]); R.push([hi[0] + shift[0] * u, hi[1] + shift[1] * u]);
  }
  const n = L.length, hem = Array.from({ length: 11 }, (_, i) => { const u = (i + 1) / 12, q = mix(L[n - 1], R[n - 1], u); return [q[0], q[1] + (drop * 4 * u * (1 - u) + wave * Math.sin(u * Math.PI * 7)) * k]; });
  const pts = [...L, ...hem, ...R.slice().reverse()], d = mixedClosed(pts, [0, n - 1, n + 11, pts.length - 1]);
  P.path(name, d, { fill, z, parent: "body" });
  P.clip(`${name}.clip`, d, "body");
  const edge = L.map((q, i) => mix(q, R[i], lit + 0.018 * Math.sin(i * 0.4)));
  P.path(`${name}.shade`, smoothClosed([...edge, ...R.map(([x, y]) => [x + 6 * k, y + 8 * k]).reverse()], 0.9), { fill: shade, z: z + 0.001, parent: "body", clip: `${name}.clip` });
  if (line) P.path(`${name}.line`, d, { stroke: pal.line, sw: 1.5 * k, z: z + 0.04, parent: "body" });
  return { L, R, hem: [L[n - 1], ...hem, R[n - 1]], clip: `${name}.clip`, rows, z, d };
}

/** A limb between three joints as a smooth tube from t0 to t1 of its length: the joint bends as a curve. */
function limbTube(ctx, J, prof, t0 = 0, t1 = 1, bow = null, n = 24) {
  const r = 0.1, on = (t) => (t < 0.5 ? J[0].map((v, i) => lerp(v, J[1][i], t * 2)) : J[1].map((v, i) => lerp(v, J[2][i], t * 2 - 1)));
  const C = [], rad = [];
  for (let i = 0; i <= n; i++) {
    const t = lerp(t0, t1, i / n);
    let q = on(t);
    if (Math.abs(t - 0.5) < r) { const v = (t - 0.5 + r) / (2 * r), a = on(0.5 - r), b = on(0.5 + r); q = a.map((x, j) => (1 - v) ** 2 * x + 2 * v * (1 - v) * J[1][j] + v * v * b[j]); }
    if (bow) q = add(q, bow(t));
    C.push(xy(ctx.toScreen(q))); rad.push(smoothRow(prof, t)[1] * ctx.k);
  }
  const L = [], R = []; let dir = [0, 1];
  C.forEach((c, i) => {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(n, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
    // pointing at the camera: the direction turns only as far as the visible length carries it, so the edges never cross
    const u = clamp(l / (0.55 * rad[i] + 1e-6)), q = [lerp(dir[0], dx / (l || 1), u), lerp(dir[1], dy / (l || 1), u)], m = Math.hypot(...q);
    if (m > 0.2) dir = [q[0] / m, q[1] / m];
    L.push([c[0] - dir[1] * rad[i], c[1] + dir[0] * rad[i]]); R.push([c[0] + dir[1] * rad[i], c[1] - dir[0] * rad[i]]);
  });
  const d0 = [C[1][0] - C[0][0], C[1][1] - C[0][1]], l0 = Math.hypot(...d0) || 1, up = [-d0[0] / l0, -d0[1] / l0];
  const cap = [160, 135, 110, 90, 70, 45, 20].map((a) => { const s = Math.sin(a * Math.PI / 180), c = Math.cos(a * Math.PI / 180), nx = [L[0][0] - C[0][0], L[0][1] - C[0][1]]; return [C[0][0] + nx[0] * c + up[0] * rad[0] * s, C[0][1] + nx[1] * c + up[1] * rad[0] * s]; });
  return { L, R, C, rad, cap }; // cap runs from the R side over the top to the L side
}

/** Paints a tube. out = "L" | "R": the side away from the body, it keeps its line up over the shoulder; the other starts at `from`. */
function paintLimb(ctx, name, T, { fill, shade, z, out, from = 4, end = 0, ring = false, cut = false }) {
  const { P, pal, k } = ctx, { L, R, cap } = T, n = L.length - 1;
  // inside a bent elbow or knee the two bones overlap: edge points that lie within the limb are no outline
  const free = (E) => E.map((q, i) => i === 0 || i === n || !T.C.some((c, j) => Math.abs(i - j) > 2 && Math.hypot(q[0] - c[0], q[1] - c[1]) < 0.97 * T.rad[j])), okL = free(L), okR = free(R), oL = L.filter((_, i) => okL[i]), oR = R.filter((_, i) => okR[i]);
  const bulge = (u) => { const q = mix(L[n], R[n], u), dx = T.C[n][0] - T.C[n - 2][0], dy = T.C[n][1] - T.C[n - 2][1], l = Math.hypot(dx, dy) || 1, s = end * k * 4 * u * (1 - u); return [q[0] + (dx / l) * s, q[1] + (dy / l) * s]; };
  const foot = [0.2, 0.5, 0.8].map(bulge), nl = oL.length - 1, pts = [...oL, ...foot, ...oR.slice().reverse(), ...(cut ? [] : cap)], d = mixedClosed(pts, cut ? [0, nl, nl + 4, pts.length - 1] : [nl, nl + 4]);
  P.path(name, d, { fill, z, parent: "body" });
  P.clip(`${name}.clip`, d, "body");
  const right = R.reduce((s, q, i) => s + (q[0] - L[i][0]) + 0.5 * (q[1] - L[i][1]), 0) > 0, [far, near] = right ? [R, L] : [L, R];
  P.path(`${name}.shade`, smoothClosed([...near.map((q, i) => mix(q, far[i], 0.74 - 0.13 * Math.exp(-(((i / n - 0.5) / 0.08) ** 2)) + 0.03 * Math.sin(i * 0.9))), ...far.map((q, i) => mix(near[i], q, 1.15)).reverse()], 0.9), { fill: shade, z: z + 0.001, parent: "body", clip: `${name}.clip` });
  const A = out === "R" ? R : L, B = out === "R" ? L : R, over = out === "R" ? cap.slice(0, 4).reverse() : cap.slice(3);
  const stroke = (id, q) => P.path(`${name}.${id}`, smoothOpen(q, 1), { stroke: pal.line, sw: 1.35 * k, z: z + 0.02, parent: "body" });
  const part = (E, i0) => E.filter((_, i) => i >= i0 && (E === L ? okL : okR)[i]);
  if (out) { stroke("outer", [...over, ...part(A, 0)]); stroke("inner", part(B, from)); } else { stroke("outer", part(A, from)); stroke("inner", part(B, from)); }
  if (ring) stroke("end", [L[n], ...foot, R[n]]);
  return T;
}
/** A crease in cloth or skin: a soft wedge, deep at one end and running out at the other. */
const crease = (ctx, id, pts, w, { fill, z, clip, opacity = 1 }) => ctx.P.path(id, ribbon(pts, pts.map((_, i) => ctx.k * w * (i === 0 ? 0.55 : Math.sin(Math.PI * (0.35 + (0.65 * i) / (pts.length - 1))) + 0.03))), { fill, z, clip, opacity, parent: "body" });
/** Line across a tube at sample i. */
const across = (T, i, sag = 0) => [0, 0.25, 0.5, 0.75, 1].map((u) => { const q = mix(T.L[i], T.R[i], u), c = T.C[Math.min(T.C.length - 1, i + 1)], b = T.C[i - 1], l = Math.hypot(c[0] - b[0], c[1] - b[1]) || 1, s = sag * 4 * u * (1 - u); return [q[0] + ((c[0] - b[0]) / l) * s, q[1] + ((c[1] - b[1]) / l) * s]; });

export function drawWardrobe(ctx) {
  const { P, pal, k, skel, pose: p } = ctx, o = (ctx.outfit = { ...FIGURE_OUTFIT, ...ctx.spec.outfit });
  const T = figureTorso(SHAPE), fwd = mv(ctx.viewM, mv(skel.Mu, [0, 0, 1])), front = fwd[2], zT = ctx.toScreen(skel.waist)[2] - 3;
  turned = Math.atan2(fwd[0], fwd[2]);
  const hem = ctx.phys?.hem ? ctx.phys.hem() : [0, 0, 0], kz = Math.max(skel.toRest(skel.kneeL)[2], skel.toRest(skel.kneeR)[2]), drape = kz > 10 ? kz * 0.8 + 8 : 0; // the knee pushes the cloth, it does not stretch it to a point
  const breath = 1 + 0.026 * p["body.breath"], body = T.map(([y, a, b, w, bf]) => (y < -390 ? [y, a * breath, b, w, bf * breath] : [y, a, b, w, bf]));
  const top = { fill: pal.vest, shade: pal.vestShadow, line: pal.vestLine }, over = { fill: pal.tie, shade: pal.tieShadow }, long = HEM[o.top] > -280;
  const stroke = (id, pts, c, sw, z, opacity = 1, clip) => P.path(id, smoothOpen(pts, 0.9), { stroke: c, sw: sw * k, z, parent: "body", opacity, clip });
  const frontOn = clamp((front + 0.25) * 5), side = front > 0 ? 0 : Math.PI;

  // seat of the trousers: joins the two legs, hidden under a long top
  if (!long) {
    const seat = clothRows(T, { from: -345, hem: -288, ease: 2.2, hang: 0 });
    const s = sheath(ctx, "pants", seat, { fill: pal.skirt, shade: pal.skirtShadow, z: zT - 0.6, drop: 5, line: false });
    for (const [n, e] of [["L", s.L], ["R", s.R]]) stroke(`pants.side${n}`, e, pal.line, 1.4, zT - 0.59);
    if (Math.abs(front) > 0.3) stroke("pants.crotch", [-306, -298, -287].map((y, i) => xy(surf(ctx, y, side + 0.06 * (2 - i) * (front > 0 ? 1 : 0), 2.4, seat))), pal.skirtLine, 1, zT - 0.58);
  }

  // the top
  const rows = clothRows(body, { hem: HEM[o.top], ease: o.top === "tshirt" ? 3 : 3.6, hang: o.top === "frock" ? 0.15 : o.top === "kurta" ? 0.32 : 0.24, flare: FLARE[o.top], drape });
  const shift = [(hem[0] * 0.9 - 0.5 * p["body.lean"]) * k * (long ? 1 : 0.15), hem[1] * k * (long ? 0.35 : 0)];
  const S = sheath(ctx, "top", rows, { ...top, z: zT, drop: long ? 5 : 3.5, wave: o.top === "frock" ? 2.6 : o.top === "kurta" ? 1.1 : 0.7, shift });
  const on = (y, f, out = 0.4, tbl = rows) => { const u = clamp((y + 310) / Math.max(1, HEM[o.top] + 310)) ** 1.5, q = surf(ctx, y, f, out, tbl); return [q[0] + shift[0] * u, q[1] + shift[1] * u]; };
  const arc = (y, dip, w, out = 0.4, n = 12, tbl = rows) => Array.from({ length: n + 1 }, (_, i) => { const u = (2 * i) / n - 1; return on(y + dip * (1 - u * u), u * w, out, tbl); });
  const fold = (id, pts, sw = 1.4, opacity = 0.9) => crease(ctx, `top.fold.${id}`, pts, sw * 1.1, { fill: pal.vestShadow, z: zT + 0.012, opacity, clip: S.clip });
  // which side the trunk leans or turns to: the cloth there bunches, on the other side it is pulled smooth
  const bend = clamp((p["body.lean"] + p["body.hipShift"] * 0.25) / 8, -1, 1), bunch = (s) => 1 + 0.6 * clamp(s * bend, -0.6, 1);
  if (o.pattern === "stripes") for (let y = -432, i = 0; y < HEM[o.top] - 6; y += 22, i++) {
    const r = S.rows.findIndex((q) => q[0] >= y), r2 = S.rows.findIndex((q) => q[0] >= y + 10); if (r < 1 || r2 < 0) break;
    const line = (j, s) => [0, 0.25, 0.5, 0.75, 1].map((u) => { const q = mix(S.L[j], S.R[j], u); return [q[0], q[1] + 3 * k * 4 * u * (1 - u) * s]; });
    P.path(`top.stripe${i}`, smoothClosed([...line(r, 1), ...line(r2, 1).reverse()], 0.6), { fill: pal.shirt, z: zT + 0.0005, parent: "body", clip: S.clip });
  }
  if (o.top === "frock") {
    for (let i = -4; i <= 4; i++) { const f = i * 0.34 + side; fold(`skirt${i}`, [on(-338, f * (side ? 1 : 0.8), 0.4), on(-285, f, 0.4), on(-216, f * (side ? 1 : 1.05), 0.4)], i % 2 ? 2.4 : 1.2, 0.8); }
    P.path("top.sash", smoothClosed([...arc(-352, 2, 1.57).map((q, i) => on(-353 + 2 * Math.sin((i / 12) * Math.PI), (i / 6 - 1) * 1.5 - turned, 1.6)), ...Array.from({ length: 13 }, (_, i) => on(-341 + 2 * Math.sin((i / 12) * Math.PI), (1 - i / 6) * 1.5 - turned, 1.6))], 0.6), { fill: pal.shirt, stroke: pal.line, sw: 1 * k, z: zT + 0.045, parent: "body" });
    stroke("top.hemTrim", S.hem.map(([x, y]) => [x, y - 6 * k]), pal.shirt, 3.4, zT + 0.013, 1, S.clip);
  } else {
    // cloth pulls from the armpits and gathers at the waist
    const low = HEM[o.top];
    for (const s of [-1, 1]) {
      const g = bunch(s);
      fold(`pit${s}`, [on(-428, side + s * 1.3), on(-417, side + s * 0.98), on(-402, side + s * 0.72), on(-388, side + s * 0.58)], 1.7 * g);
      fold(`pit2${s}`, [on(-416, side + s * 1.35), on(-404, side + s * 1.12), on(-386, side + s * 0.98)], 1.4 * g);
      fold(`waist${s}`, [on(-358, side + s * 1.42), on(-350, side + s * 1.08), on(-347, side + s * 0.7), on(-350, side + s * 0.42)], 1.9 * g);
      fold(`waist2${s}`, [on(-344, side + s * 1.42), on(-334, side + s * 1.15), on(-329, side + s * 0.86)], 1.6 * g);
      if (!long) fold(`hem${s}`, [on(low - 2, side + s * 0.86), on(low - 14, side + s * 0.8), on(low - 28, side + s * 0.9)], 1.5);
    }
    if (o.top === "kurta") for (const [i, f] of [-1.05, -0.62, -0.24, 0.3, 0.7, 1.1].entries()) fold(`fall${i}`, [on(low - 1, side + f * 1.04), on(low - 34 - 9 * (i % 2), side + f * 1.02), on(low - 66 - 16 * (i % 3), side + f * 0.95)], i % 2 ? 2 : 2.8, 0.85);
  }
  if (o.top === "kurta") {
    if (o.pattern === "border") stroke("top.border", S.hem.map(([x, y]) => [x, y - 7 * k]), pal.shirt, 8, zT + 0.013, 1, S.clip), stroke("top.border2", S.hem.map(([x, y]) => [x, y - 15 * k]), pal.shirt, 1.6, zT + 0.013, 1, S.clip);
    for (const s of [-1, 1]) if (surf(ctx, -230, s * 1.45, 0, rows)[2] > ctx.toScreen(skel.U([0, -230, 0], 0))[2] - 4 && Math.cos(s * 1.45 + turned) > 0.1) stroke(`top.slit${s > 0 ? "L" : "R"}`, [on(-246, s * 1.45), on(-220, s * 1.45), on(HEM.kurta, s * 1.45)], pal.vestLine, 1.5, zT + 0.03);
  }

  // layer over the top
  let outer = S;
  if (o.over !== "none") {
    const card = o.over === "cardigan", h = card ? -262 : -292;
    const rows2 = clothRows(body, { hem: h, ease: card ? 7 : 5.5, hang: 0.6, flare: card ? 4 : 1, drape });
    outer = sheath(ctx, "over", rows2, { ...over, z: zT + 0.1, drop: 3.5 });
    const at = (y, f, out = 0.5) => xy(surf(ctx, y, f, out, rows2));
    for (const s of [-1, 1]) [[[-428, 1.3], [-415, 1], [-398, 0.76]], [[-356, 1.4], [-346, 1.08], [-342, 0.72], [-345, 0.5]], [[-338, 1.42], [-328, 1.18], [-323, 0.9]], ...(card ? [[[h - 1, 0.95], [h - 22, 0.9], [h - 46, 0.98]], [[h - 1, 0.6], [h - 16, 0.58], [h - 32, 0.64]]] : [])].forEach((q, i) => crease(ctx, `over.fold${s}${i}`, q.map(([y, f]) => at(y, side + s * f)), i ? 2 : 1.6, { fill: pal.tieShadow, z: zT + 0.112, opacity: 0.9, clip: outer.clip }));
    if (front > -0.2) {
      // the opening shows the top below it: V to the chest, then a strip (cardigan) or closed with buttons (waistcoat)
      const edge = (s) => (card ? [[-459, 0.9], [-440, 0.55], [-415, 0.36], [-380, 0.27], [-330, 0.25], [h - 1, 0.3]] : [[-459, 0.95], [-440, 0.5], [-420, 0.26], [-400, 0.02], [-398, 0]]).map(([y, f]) => at(y, s * f, 0.6));
      const gap = [...edge(-1), ...edge(1).reverse()], d = smoothClosed(gap, 0.45);
      P.path("over.open", d, { fill: pal.vest, z: zT + 0.12, parent: "body", opacity: frontOn });
      P.clip("over.openClip", d, "body");
      P.path("over.openShade", smoothClosed([...edge(-1), ...edge(-1).map(([x, y]) => [x + 5 * k, y + 2 * k]).reverse()], 0.6), { fill: pal.vestShadow, z: zT + 0.121, parent: "body", clip: "over.openClip", opacity: frontOn });
      for (const s of [-1, 1]) stroke(`over.edge${s > 0 ? "L" : "R"}`, edge(s), pal.line, 1.3, zT + 0.14, frontOn);
      if (!card) { stroke("over.front", [at(-398, 0), at(-350, 0.03), at(h, 0.07)], pal.line, 1.1, zT + 0.14, frontOn); for (const y of [-386, -364, -342, -320]) P.path(`over.button${y}`, circle(at(y, -0.07, 0.9), 2 * k), { fill: pal.shirt, stroke: pal.line, sw: 0.7 * k, z: zT + 0.145, parent: "body", opacity: clamp((front - 0.1) * 8) }); }
      for (const s of [-1, 1]) stroke(`over.pocket${s > 0 ? "L" : "R"}`, [at(-330, s * 0.5), at(-327, s * 0.75), at(-329, s * 1.0)], pal.line, 1.2, zT + 0.13, 0.8 * frontOn);
    }
  }

  // neckline: skin, then collar or band, in front of everything the neck stands behind
  const zN = zT + 0.15, dipY = { tshirt: 9, shirt: 17, kurta: 8, frock: 8 }[o.top];
  if (front > -0.2) {
    const open = o.top === "shirt" ? [on(-458, -1.1), on(-448, -0.55), on(-428, 0), on(-448, 0.55), on(-458, 1.1)] : arc(-456, dipY + 3, 1.15);
    P.path("neck.skin", smoothClosed([...open, ...arc(-461, 0, 1, -1).reverse()], o.top === "shirt" ? 0.3 : 0.7), { fill: pal.skin, z: zN, parent: "body" });
    if (o.top === "tshirt") stroke("top.neckband", arc(-456, dipY + 3.5, 1.2, 0.8), pal.vestLine, 5, zN + 0.01), stroke("top.neckband2", arc(-456, dipY + 3.5, 1.2, 0.8), o.pattern === "stripes" ? pal.shirt : pal.vestShadow, 3, zN + 0.011);
    if (o.top === "frock") for (const s of [-1, 1]) P.path(`top.collar${s > 0 ? "L" : "R"}`, smoothClosed([on(-457, s * 1.3), on(-449, s * 0.6, 1), on(-445, s * 0.04, 1), on(-434, s * 0.1, 1), on(-431, s * 0.42, 1), on(-440, s * 0.85, 1)], 0.8), { fill: pal.shirt, stroke: pal.line, sw: 1 * k, z: zN + 0.02, parent: "body", opacity: frontOn });
    if (o.top === "kurta") {
      P.path("top.placket", smoothClosed([on(-446, -0.08, 0.8), on(-446, 0.08, 0.8), on(-386, 0.075, 0.8), on(-379, 0, 0.8), on(-386, -0.075, 0.8)], 0.1), { fill: o.pattern === "border" ? pal.shirt : pal.vest, stroke: pal.vestLine, sw: 0.9 * k, z: zN - 0.02, parent: "body", opacity: frontOn, clip: o.over === "none" ? undefined : "over.openClip" });
      for (const y of [-436, -418, -400]) P.path(`top.button${y}`, circle(on(y, 0, 1), 1.7 * k), { fill: o.pattern === "border" ? pal.vest : pal.vestLine, z: zN - 0.01, parent: "body", opacity: clamp((front - 0.1) * 8), clip: o.over === "none" ? undefined : "over.openClip" });
      for (const s of [-1, 1]) P.path(`top.collar${s > 0 ? "L" : "R"}`, smoothClosed([on(-456, s * 1.25, 0.6), on(-449, s * 0.6, 1), on(-444, s * 0.06, 1.2), on(-451, s * 0.07, 1), on(-456, s * 0.6, 0.6), on(-463, s * 1.2, 0)], 0.6), { fill: o.pattern === "border" ? pal.shirt : pal.vest, stroke: pal.line, sw: 1 * k, z: zN + 0.02, parent: "body", opacity: frontOn });
    }
    if (o.top === "shirt") {
      stroke("top.placket", [on(-428, 0.0), on(-360, 0.02), on(HEM.shirt, 0.03)], pal.vestLine, 1, zT + 0.03, frontOn);
      for (const y of [-416, -390, -364, -338, -312]) P.path(`top.button${y}`, circle(on(y, -0.06, 0.8), 1.7 * k), { fill: pal.shirt, stroke: pal.vestLine, sw: 0.6 * k, z: zT + 0.031, parent: "body", opacity: clamp((front - 0.1) * 8) });
      P.path("top.pocket", smoothClosed([on(-408, 0.32), on(-408, 0.66), on(-386, 0.67), on(-382, 0.5), on(-386, 0.32)], 0.1), { fill: pal.vest, stroke: pal.vestLine, sw: 1 * k, z: zT + 0.02, parent: "body", opacity: frontOn });
      for (const s of [-1, 1]) P.path(`top.collar${s > 0 ? "L" : "R"}`, smoothClosed([on(-460, s * 1.35, 0), on(-452, s * 0.75, 0.6), on(-436, s * 0.1, 1), on(-426, s * 0.4, 1.6), on(-441, s * 0.92, 1.6)], 0.25), { fill: pal.vest, stroke: pal.line, sw: 1.1 * k, z: zN + 0.02, parent: "body", opacity: frontOn });
    }
  }
  if (front < 0.5 && o.top !== "tshirt") {
    const back = (y) => Array.from({ length: 9 }, (_, i) => on(y, Math.PI + (i / 4 - 1) * 1.2, 1));
    P.path("top.collarBack", smoothClosed([...back(-459), ...back(o.top === "kurta" ? -451 : -447).reverse()], 0.7), { fill: o.top === "frock" || o.pattern === "border" ? pal.shirt : pal.vest, stroke: pal.line, sw: 1 * k, z: front > -0.2 ? zN + 0.005 : zN, parent: "body" });
  }

  // scarf (dupatta): a soft band round the neck with both ends down the front
  if (o.scarf) {
    const tbl = outer.rows, at = (y, f, out) => xy(surf(ctx, y, f, out, tbl)), W = { fill: pal.tie, stroke: pal.line, sw: 1.2 * k, parent: "body" };
    // one long cloth: a soft loop over the chest, one end falls in front, the other one over the back shoulder. The free ends
    // widen downward, their edges run in waves, and they trail the body (hem physics) and stir with the air.
    const T0 = ctx.time ?? 0, sway = (y, d) => { const u = clamp((y + 425) / 170); return [(hem[0] * 1.5 * u + 2.6 * u * Math.sin(T0 * 1.3 - y * 0.028 + d)) * k, hem[1] * 0.8 * u * k]; };
    const end = (id, s, base, e, z) => {
      const ys = Array.from({ length: 12 }, (_, i) => lerp(-452, e, i / 11)), row = (u) => ys.map((y, i) => { const v = i / 11, w = 0.36 + 0.2 * v, c = 0.78 + 0.07 * Math.sin(v * 5 + 0.6), q = at(y, base + s * (c + (u - 0.5) * w + 0.035 * Math.sin(v * 9 + u * 7)), 4 + 2 * v * Math.sin(u * 8)), o = sway(y, u * 1.4 + s); return [q[0] + o[0], q[1] + o[1]]; });
      const A = row(0), B = row(1), hemL = Array.from({ length: 9 }, (_, i) => { const u = (i + 1) / 10, a = mix(A[11], B[11], u); return [a[0], a[1] + (3 * Math.sin(u * Math.PI * 3) + 4 * u * (1 - u)) * k]; });
      const d = mixedClosed([...A, ...hemL, ...B.slice().reverse()], [0, 11, 21, 32]);
      P.path(id, d, { ...W, z }); P.clip(`${id}.clip`, d, "body");
      for (const [i, u] of [0.16, 0.38, 0.6, 0.83].entries()) crease(ctx, `${id}.fold${i}`, row(u).slice(i % 2 ? 2 : 0).reverse(), i % 2 ? 2 : 3, { fill: pal.tieShadow, z: z + 0.01, clip: `${id}.clip` });
      const up = (dy) => [A[11], ...hemL, B[11]].map(([x, y]) => [x, y - dy * k]);
      stroke(`${id}.trim`, up(8), pal.shirt, 4, z + 0.02, 1, `${id}.clip`); stroke(`${id}.trim2`, up(14), pal.shirt, 1.4, z + 0.02, 1, `${id}.clip`);
    };
    if (front > -0.1) {
      end("scarfR", -1, 0, -248, zN + 0.19);
      const bow = (y0, y1, w, sag = 2) => Array.from({ length: 13 }, (_, i) => { const u = i / 6 - 1, q = at(lerp(y1, y0, Math.abs(u) ** sag), u * w, 4.5); return [q[0] + sway(-400, 0)[0] * 0.25 * (1 - u * u), q[1]]; });
      const d = smoothClosed([...bow(-460, -438, 1.2, 1.7), ...bow(-448, -380, 1.42, 2).reverse()], 0.8);
      P.path("scarfL", d, { ...W, z: zN + 0.2 }); P.clip("scarfL.clip", d, "body");
      [[-457, -428, 1.25, 1.8, 2], [-454, -411, 1.32, 1.9, 3], [-450, -394, 1.38, 2, 2.6]].forEach(([a, b, w, g, t], i) => P.path(`scarfL.fold${i}`, ribbon(bow(a, b, w, g), Array.from({ length: 13 }, (_, j) => (0.25 + t * Math.sin((Math.PI * (j + (i % 2 ? 1.5 : -1))) / 13) ** 2) * k)), { fill: pal.tieShadow, z: zN + 0.21, parent: "body", clip: "scarfL.clip" }));
    }
    if (front < 0.35) { end("scarf.back", -1, Math.PI, -286, zN + (front < 0.1 ? 0.2 : -0.5)); if (front < 0.1) { const b = (y, w, d = 0) => Array.from({ length: 9 }, (_, i) => { const u = i / 4 - 1; return at(y + d * (1 - u * u), Math.PI + u * w, 4.5); }); P.path("scarf.backLoop", smoothClosed([...b(-462, 1.4), ...b(-440, 1.25, 12).reverse()], 0.8), { ...W, z: zN + 0.22 }); P.path("scarf.backFold", ribbon(b(-451, 1.3, 10), Array.from({ length: 9 }, (_, i) => (0.3 + 1.6 * Math.sin((Math.PI * i) / 8)) * k)), { fill: pal.tieShadow, z: zN + 0.23, parent: "body" }); } }
  }

  const chestX = ctx.toScreen(skel.chest)[0];
  for (const s of ["L", "R"]) drawArm(ctx, s, o, chestX, front);
  for (const s of ["L", "R"]) drawLeg(ctx, s, o, long && S.hem, front);
}

function drawArm(ctx, s, o, chestX, front) {
  const { P, pal, k, skel } = ctx, J = ["shoulder", "elbow", "wrist"].map((n) => skel[n + s]), zm = J.reduce((m, q) => m + ctx.toScreen(q)[2], 0) / 3 + 0.5;
  // an arm beside the body lies over the cloth at the shoulder; only the far arm of a turned figure goes behind it
  const z = ctx.toScreen(J[0])[2] > -9 ? Math.max(zm, ctx.toScreen(skel.waist)[2] - 2.78) : zm;
  const prof = figureLimb(SHAPE, "arm"), card = o.over === "cardigan", kind = card ? "long" : o.sleeves, C = card ? [pal.tie, pal.tieShadow, pal.tieShadow] : [pal.vest, pal.vestShadow, pal.vestLine];
  const q = ctx.toScreen(J[0]), out = Math.abs(front) < 0.35 ? null : q[0] + (ctx.toScreen(J[1])[0] - q[0]) * 0.15 > chestX ? "R" : "L";
  // which edge of the tube lies away from the body: L is the screen-left edge of a hanging arm, the right one of a raised arm
  const orient = (T) => out && ((T.R[4][0] - T.L[4][0]) * (out === "R" ? 1 : -1) >= -0.2 * k ? "R" : "L");
  // the muscle of the forearm and upper arm bulge a little to the outside, so the arm is no straight pipe
  const m = s === "L" ? 1 : -1, bow = (t) => mv(skel.Mu, [m * (1.1 * Math.sin(Math.PI * clamp(t * 2)) + 1.3 * Math.sin(Math.PI * clamp(t * 2 - 1))), 0, 1.2 * Math.sin(Math.PI * clamp(t * 2))]);
  const tube = (p, a, b) => limbTube(ctx, J, p, a, b, bow);
  if (kind !== "long") paintLimb(ctx, `arm${s}`, tube(prof, 0, 1), { fill: pal.skin, shade: pal.skinShadow, z, out: orient(tube(prof, 0, 1)) });
  if (kind !== "long") { const b = tube(prof, 0, 1), [A, B] = orient(b) === "R" ? [b.L, b.R] : [b.R, b.L]; for (const [i, u] of [[12, 0.5], [13, 0.34]]) crease(ctx, `arm${s}.elbow${i}`, [A[i], mix(A[i], B[i], u * 0.5), mix(A[i - 1], B[i - 1], u)], 0.8, { fill: pal.skinLine, z: z + 0.015, opacity: 0.75, clip: `arm${s}.clip` }); }
  const end = { short: 0.27, elbow: 0.46, long: 1 }[kind], puff = o.top === "frock" && !card;
  const ease = puff ? (t) => 2 + 7 * Math.sin(Math.PI * clamp(t / 0.3)) : kind === "long" ? (t) => 2.2 + 2.2 * Math.sin(Math.PI * clamp((t - 0.2) / 0.8)) + (o.top === "kurta" && !card ? 1.4 * t : 0) : (t) => 1.8 + (6.5 * t) / end * 0.6;
  const sl = tube(Array.from({ length: 15 }, (_, i) => { const t = (i / 14) * end; return [t, smoothRow(prof, t)[1] + ease(t)]; }), 0, end), name = `sleeve${s}`;
  paintLimb(ctx, name, sl, { fill: C[0], shade: C[1], z: z + 0.05, out: orient(sl), end: 2, ring: true });
  const line = (id, pts, c, sw, op = 1) => P.path(`${name}.${id}`, smoothOpen(pts, 0.9), { stroke: c, sw: sw * k, z: z + 0.065, parent: "body", opacity: op, clip: `${name}.clip` });
  const n = sl.L.length - 1;
  if (o.pattern === "stripes" && !card) for (const i of [7, 15]) line(`stripe${i}`, across(sl, i, 1.5 * k), pal.shirt, 9);
  if (puff) line("cuff", across(sl, n - 2, 1.5 * k), pal.shirt, 5);
  else if (kind === "short") line("hem", across(sl, n - 2, 1.5 * k), C[1], 1.2);
  else {
    // cuff, and the creases where the elbow bends
    if (o.pattern === "border" && !card) line("border", across(sl, n - 1, 1.5 * k), pal.shirt, 6);
    else line("cuff", across(sl, n - 2, 1.5 * k), C[2], 1.1);
    const i = Math.round((0.5 / end) * n), In = orient(sl) === "R" ? sl.L : sl.R, Out = In === sl.L ? sl.R : sl.L;
    // the more the elbow bends, the deeper the folds on its inner side; a loose ring of cloth above the cuff
    const e0 = ctx.toScreen(J[0]), e1 = ctx.toScreen(J[1]), e2 = ctx.toScreen(J[2]), a1 = Math.atan2(e1[1] - e0[1], e1[0] - e0[0]), a2 = Math.atan2(e2[1] - e1[1], e2[0] - e1[0]), turn = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))), w = 1.3 + 1.5 * clamp(turn / 1.4), [I0, O0] = Math.sin(a2 - a1) > 0 ? [sl.L, sl.R] : [sl.R, sl.L], [A, B] = turn > 0.25 ? [I0, O0] : [In, Out];
    const cr = (id, j, u, dj, ww) => A[j] && B[j + dj] && crease(ctx, `${name}.${id}`, [A[j], mix(A[j], B[j], u * 0.45), mix(A[j + dj], B[j + dj], u)], ww, { fill: C[1], z: z + 0.065, clip: `${name}.clip` });
    if (kind === "long") { cr("crease1", i - 2, 0.6, -1, w); cr("crease2", i, 0.75, 0, w * 1.15); cr("crease3", i + 2, 0.55, 1, w); cr("loose1", n - 5, 0.6, 1, 1.4); cr("loose2", n - 4, 0.4, 1, 1.1); }
    cr("arm", Math.round(i * 0.35), 0.5, 2, 1.4);
  }
}

function drawLeg(ctx, s, o, hem, front) {
  const { P, pal, k, skel } = ctx, J = ["hip", "knee", "ankle"].map((n) => skel[n + s]), zs = J.map((q) => ctx.toScreen(q)[2]), zl = (zs[0] + zs[1] + zs[2]) / 3;
  const z = Math.min(zl - 30, ctx.toScreen(skel.waist)[2] - 3.7) + zl * 1e-4, prof = figureLimb(SHAPE, "leg"), name = `leg${s}`;
  // thigh forward, calf back: the long S of a leg from the side; from the front the calf stands a little outward
  const m = s === "L" ? 1 : -1, bow = (t) => [m * (2.2 * Math.sin(Math.PI * clamp(t * 2)) + 2.6 * Math.sin(Math.PI * clamp(t * 2 - 1))), 0, (o.top === "kurta" ? 6 * clamp(1 - t / 0.3) : 0) + 3 * Math.sin(Math.PI * clamp(t * 2)) - 4.5 * Math.sin(Math.PI * clamp((t - 0.47) / 0.53))];
  const tube = (p, a, b) => limbTube(ctx, J, p, a, b, bow, 28), out = Math.abs(front) < 0.35 ? null : ctx.toScreen(J[0])[0] > ctx.toScreen(skel.pelvis)[0] ? "R" : "L";
  const line = (id, pts, c, sw, op = 1, clip = `${name}.clip`) => P.path(`${name}.${id}`, smoothOpen(pts, 0.9), { stroke: c, sw: sw * k, z: z + 0.015, parent: "body", opacity: op, clip });
  const cloth = o.bottom === "pants" ? [[0, 2.4], [0.2, 2.2], [0.46, 1.5], [0.56, 1.6], [0.68, 2.6], [0.86, 3.6], [1, 4.4]] : o.bottom === "shalwar" ? [[0, 5], [0.2, 7], [0.5, 11], [0.7, 10], [0.84, 8], [0.93, 4], [1, 3]] : o.bottom === "shorts" ? [[0, 2.4], [0.2, 4], [0.45, 6.4]] : null;
  let T;
  const bare = !cloth || o.bottom === "shorts";
  if (bare) {
    T = paintLimb(ctx, name, tube(prof, 0, 1), { fill: pal.skin, shade: pal.skinShadow, z, out, from: 5 });
    if (front > 0.2) line("knee", [mix(T.L[15], T.R[15], 0.3), mix(T.L[16], T.R[16], 0.5), mix(T.L[15], T.R[15], 0.68)], pal.skinLine, 1, 0.7);
    const t0 = o.socks === "knee" ? 0.58 : 0.86, so = tube(prof.map(([t, r]) => [t, r + 0.9]), t0, 1);
    paintLimb(ctx, `sock${s}`, so, { fill: pal.socks, shade: pal.socksShadow, z: z + 0.02, out: null, from: 0, cut: true });
    P.path(`sock${s}.top`, smoothOpen(across(so, 1, 1.5 * k), 0.9), { stroke: pal.line, sw: 1.1 * k, z: z + 0.045, parent: "body" });
  }
  if (cloth) {
    const end = cloth.at(-1)[0], id = bare ? `short${s}` : name;
    T = paintLimb(ctx, id, tube(Array.from({ length: 21 }, (_, i) => { const t = (i / 20) * end; return [t, smoothRow(prof, t)[1] + smoothRow(cloth, t)[1]]; }), 0, end), { fill: pal.skirt, shade: pal.skirtShadow, z: z + (bare ? 0.05 : 0), out, from: 6, end: 2, ring: true });
    const n = T.L.length - 1, put = (nm, pts, sw) => P.path(`${id}.${nm}`, smoothOpen(pts, 0.9), { stroke: nm === "cuff" ? pal.skirtLine : pal.skirtShadow, sw: sw * k, z: z + (bare ? 0.065 : 0.015), parent: "body", clip: `${id}.clip` });
    if (o.bottom === "pants") { 
      // pulled from the crotch, gathered behind and beside the knee, stacked on the shoe
      const kn = ctx.toScreen(J[1]), hp = ctx.toScreen(J[0]), an = ctx.toScreen(J[2]), flex = clamp(Math.abs(Math.atan2(kn[0] - hp[0], kn[1] - hp[1]) - Math.atan2(an[0] - kn[0], an[1] - kn[1])) / 0.9), c = (nm, i, j, u, w, q = T) => { const [A, B] = (nm.length + i) % 2 ? [q.L, q.R] : [q.R, q.L]; crease(ctx, `${id}.${nm}`, [A[i], mix(A[i], B[i], u * 0.45), mix(A[i + j], B[i + j], u)], w, { fill: pal.skirtShadow, z: z + 0.015, clip: `${id}.clip` }); };
      c("hip", 6, 2, 0.6, 2); c("hip2", 7, 3, 0.45, 1.6); c("knee", 13, -1, 0.62, 1.8 + 2 * flex); c("knee2", 14, 0, 0.5, 1.6 + 2 * flex); c("knee3", 16, 1, 0.66, 1.8 + 1.5 * flex); c("shin", 20, 2, 0.45, 1.4); c("break", n - 4, 1, 0.75, 2); c("break2", n - 3, 1, 0.6, 1.7); c("break3", n - 2, 1, 0.8, 1.6);
    }
    if (o.bottom === "shorts") put("hem", across(T, n - 2, 1.5 * k), 1.3);
    if (o.bottom === "shalwar") { [0.2, 0.42, 0.63, 0.82].forEach((u, i) => { const a = 7 + (i % 2) * 3, w = 0.04 * (i % 2 ? 1 : -1); crease(ctx, `${id}.fall${i}`, [mix(T.L[n - 4], T.R[n - 4], 0.5 + (u - 0.5) * 0.9), mix(T.L[20], T.R[20], u + w), mix(T.L[15], T.R[15], u - w), mix(T.L[a], T.R[a], u)], i % 2 ? 1.9 : 2.5, { fill: pal.skirtShadow, z: z + 0.015, clip: `${id}.clip` }); }); put("cuff", across(T, n - 3, 1.5 * k), 1.2); }
  }
  // shade the hem throws on the leg
  if (hem) P.path(`${name}.hemShade`, smoothClosed([...hem, ...hem.map(([x, y]) => [x, y + 9 * k]).reverse()], 0.5), { fill: bare && !cloth ? pal.skinShadow : pal.skirtShadow, z: z + 0.016, parent: "body", clip: `${bare && cloth ? "short" + s : name}.clip` });
  drawShoe(ctx, s, 80 * FIG.now.foot);
}
