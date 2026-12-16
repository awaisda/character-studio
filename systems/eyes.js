// Anime eyes (sclera, iris, pupil, 3 highlights, upper/lower lids, lashes, crease) and eyebrows.
import { HEAD, FEATURES } from "../parts/head.js";
import { clamp, lerp } from "../engine/math.js";
import { smoothClosed, smoothOpen, mixedClosed, ribbon, ellipsePts } from "../engine/drawlist.js";
import { surfaceFrame, headSpace } from "./frame.js";
import { FIG } from "./figure.js";

// Front of the measured face, head-local rows [y, half-width, front z, back z, centre ridge] (parts/head.js HEAD, y + 6).
// shortcut: copied from parts/head.js (not exported there); re-copy if the head is re-measured
// face rows from the measured head (part y + 6 = head-local y), from the brow line down
// recomputed when the active HEAD table changes (per-character head.json)
let FACE, faceOf;
const face = () => (faceOf === HEAD ? FACE : ((faceOf = HEAD), (FACE = HEAD.filter((r) => r[0] >= -44).map(([y, ...r]) => [y + 6, ...r]))));
/** Face surface at head-local (x, y): { x (clamped inside the face), z }. Same superellipse sections as the head part. */
export function faceAt(x, y) {
  const FACE = face();
  let i = 1; while (i < FACE.length - 1 && FACE[i][0] < y) i++;
  const a = FACE[i - 1], b = FACE[i], t = clamp((y - a[0]) / (b[0] - a[0])), [W, zf, zb, R] = [1, 2, 3, 4].map((j) => lerp(a[j], b[j], t));
  if (W < 0.5) return { x: 0, z: zf }; // at or past the tip of the chin
  const xc = clamp(x, -0.97 * W, 0.97 * W), zm = (zf + zb) / 2, c = Math.sqrt(1 - Math.abs(xc / W) ** 2.3);
  return { x: xc, z: zm + (zf - zm) * c ** (2 / 2.3) + R * Math.exp(-((xc / 2.6) ** 2)) };
}
/** Design points [u, v] of a frame wrapped onto the face surface (sunk by `inset`) -> screen [x, y]. Keeps features on
 *  the face at any yaw/pitch: a flat frame let the far eye's outer corner float past the cheek silhouette. */
export function onFace(hs, fr, pts, inset = 0) {
  return pts.map(([u, v]) => { const q = fr.at(u, v), f = faceAt(q[0], q[1]), s = hs.toScreen([f.x, q[1], f.z - inset]); return [s[0], s[1]]; });
}

// thin tonal brow (reference: faint, mostly under the fringe)
const BROW = "#6A4B45";
const N = 11; // samples along each lid
// inner and outer corners, eye-local (u toward outer corner); measured on the reference: eye ~20.5 wide, centred at +-22
// narrowed to ~17.8 so the dark iris fills most of the opening (reference: little white)
// facereview 2026-12-14: opening x0.85 wide, lids x0.8 tall (eye_w 0.344 -> ref 0.264, eye_h 0.312 -> ref 0.226)
// features.eye (figures): the whole eye drawn larger, the iris in the middle of the opening
const EYE = () => FEATURES.eye ?? 1;
const I = [-7.3, 1.0], O = [7.8, -0.8];
// thin brownish lid line (reference has no black lash)
const LID = "#3A2520";
// soft lash tail: mid-tone, neither dark line nor skin
const LASH_SOFT = "#A87868";

/** Lid curves for one eye. Returns { upper:[[u,v]], lower:[[u,v]], q } in eye-local space. */
export function lidCurves(o, tilt, lowerRaise, happy, blink, gy = 0) {
  let q = clamp(o * (1 - blink), 0, 1.35);
  if (q > 1 && FEATURES.tall > 1) q = 1 + (q - 1) * 0.35; // eyes drawn tall have little left to open
  const upper = [], lower = [];
  for (let i = 0; i < N; i++) {
    const s = i / (N - 1), u = lerp(I[0], O[0], s), base = lerp(I[1], O[1], s);
    let L = 6.1 * (FEATURES.low ?? 1) * Math.sin(Math.PI * s ** 1.1) * (1 - 0.5 * lowerRaise) - lowerRaise * 1.6 * Math.sin(Math.PI * s);
    let U = -6.9 * (FEATURES.tall ?? 1) * Math.sin(Math.PI * s ** 0.78);
    if (tilt > 0) U += tilt * 6.5 * (1 - s) ** 1.3; // angry: inner corner pressed down
    else U += -tilt * 5.5 * s ** 1.4; // sad: outer corner droops
    // lids follow the gaze: looking down lowers the upper lid, up lifts it; blink pushes the lower lid up
    const sn = Math.sin(Math.PI * s);
    U += gy * 2.6 * sn; L += gy * 1.0 * sn - blink * 1.4 * sn;
    const arc = -5 * Math.sin(Math.PI * s); // happy closed-eye arch
    const closed = lerp(L + 0.6, arc, happy);
    L = lerp(L, arc + 0.6, happy * clamp(1 - q * 1.5));
    upper.push([u, base + lerp(closed, U, q)]);
    lower.push([u, base + L]);
  }
  for (let i = 0; i < N; i++) if (upper[i][1] > lower[i][1]) upper[i][1] = lower[i][1]; // lids never cross
  return { upper, lower, q };
}

const shift = (pts, dv) => pts.map(([u, v]) => [u, v + dv]);

export function drawEyes(ctx) {
  const { pose: p, P, pal, k } = ctx, hs = headSpace(ctx);
  for (const side of ["R", "L"]) {
    const m = side === "R" ? -1 : 1; // character's right eye sits at -x
    const E = EYE(), at = [m * (FEATURES.apart ?? 22), 8.4, 37.5], flat = surfaceFrame(at, [m * 0.34, 0.05, 1], m), vis = hs.facing(flat.n);
    // figures: in profile the near eye turns a little toward the camera, as a drawn profile eye does
    const side90 = E > 1 || FEATURES.eye ? clamp((0.8 - hs.facing([0, 0, 1])) / 0.7) : 0, fr = side90 && vis > hs.facing([0, 0, 1]) ? surfaceFrame(at, [m * lerp(0.34, 0.85, side90), 0.05, 1], m) : flat;
    if (vis < 0.08) continue;
    const z = hs.toScreen(fr.pos)[2] + 1, op = clamp((vis - 0.08) / 0.2);
    // profile (near eye only): blend the wrapped face surface toward the eye's own plane, sunk back from the nose bridge,
    // so the eye reads as a narrow wedge instead of a wide band wrapping round the cheek to the hair
    // and squeezed 40% toward the outer corner: reference profile eye is a tall sliver set back from the nose (facereview w/h 0.5)
    const f0 = hs.facing([0, 0, 1]), w = vis > f0 ? clamp((0.8 - f0) / 0.5) : 0, z0 = faceAt(fr.pos[0], fr.pos[1]).z;
    const wrap = w > 0 ? (pts) => pts.map(([u, v]) => { const q = fr.at(lerp(u, O[0], (FEATURES.eye ? 0.12 : 0.4) * w), v), f = faceAt(q[0], q[1]), s = hs.toScreen([lerp(f.x, q[0], w), q[1], lerp(f.z, q[2] - fr.pos[2] + z0, w) - 0.4 - 3 * w]); return [s[0], s[1]]; }) : (pts) => onFace(hs, fr, pts, 0.4);
    const map = E === 1 ? wrap : (pts) => wrap(pts.map(([u, v]) => [u * E, v * E]));
    // cheek raise: a smile pushes the lower lid up (corrective shape)
    const cheek = clamp((p["mouth.smile.R"] + p["mouth.smile.L"]) / 2) * 0.5;
    const { upper, lower, q } = lidCurves(p[`eye.open.${side}`], p[`eye.lid.${side}`], clamp(p[`eye.lower.${side}`] + cheek), p[`eye.happy.${side}`], p["eye.blink"], clamp(p["gaze.y"], -1, 1));
    const g = `eye${side}`, clip = `${g}.clip`;
    if (q > 0.02 && upper.some((pt, i) => lower[i][1] - pt[1] > 0.4)) {
      const sclera = map(upper.concat(lower.slice().reverse()));
      P.clip(clip, smoothClosed(sclera, 0.6), "head");
      P.path(`${g}.sclera`, smoothClosed(sclera, 0.6), { fill: pal.sclera, z, parent: "head", opacity: op });
      // profile: grey the sclera so no white wedge shows at the profile edge
      if (w > 0.05) P.path(`${g}.scleraSide`, smoothClosed(sclera, 0.6), { fill: pal.scleraShadow, z: z + 0.005, parent: "head", opacity: w * op });
      P.path(`${g}.lidShadow`, ribbon(map(shift(upper, 2.2)), upper.map(() => 2.4 * k)), { fill: pal.scleraShadow, z: z + 0.01, parent: "head", clip, opacity: 0.7 * op });
      // iris follows gaze but stays inside the eye opening (clip + clamp); big, tall, near the inner corner (reference)
      const isz = p["eye.iris"], big = FEATURES.iris ?? 1, sqz = 1 - 0.3 * p["eye.blink"], gx = clamp(p["gaze.x"] * m, -1, 1), gy = clamp(p["gaze.y"], -1, 1);
      const icx = (FEATURES.eye ? -0.2 : -1.2) + gx * (FEATURES.eye ? 3.4 : 4.6), cy = 0.9 + gy * 3.2, rx = 6.9 * isz * big, ry = 8.2 * isz * big * sqz; // gaze mirrored through m
      P.path(`${g}.iris`, smoothClosed(map(ellipsePts(icx, cy, rx, ry, 20)), 1), { fill: `url(#${ctx.id}.irisGrad)`, stroke: pal.irisLine, sw: 0.35 * k, z: z + 0.02, parent: "head", clip, opacity: op });
      P.path(`${g}.irisTop`, smoothClosed(map(ellipsePts(icx, cy - 4.4 * isz, 5.8 * isz, 3.6 * isz, 14)), 1), { fill: pal.irisDark, z: z + 0.03, parent: "head", clip, opacity: 0.8 * op });
      P.path(`${g}.irisGlow`, smoothClosed(map(ellipsePts(icx, cy + 4.6 * isz, 4.4 * isz, 2.6 * isz, 14)), 1), { fill: pal.irisGlow, z: z + 0.04, parent: "head", clip, opacity: 0.4 * op });
      const pr = p["eye.pupil"] * isz;
      P.path(`${g}.pupil`, smoothClosed(map(ellipsePts(icx, cy + 0.4, 2.8 * pr, 4 * pr, 14)), 1), { fill: pal.pupil, z: z + 0.05, parent: "head", clip, opacity: 0.55 * op });
      // fixed light from the upper left of the screen: main highlight on the screen-left of the iris, small one opposite
      const sp = p["eye.sparkle"], hx = icx - 2.6 * m, so = clamp(sp) * op;
      P.path(`${g}.hl1`, smoothClosed(map(ellipsePts(hx, cy - 3.6, 1.7 * (0.6 + 0.4 * sp), 2.2 * (0.6 + 0.4 * sp), 12)), 1), { fill: pal.eyeHighlight, z: z + 0.06, parent: "head", clip, opacity: so });
      P.path(`${g}.hl2`, smoothClosed(map(ellipsePts(icx + 2.8 * m, cy + 3.8, 1.1, 1.1, 10)), 1), { fill: pal.eyeHighlight, z: z + 0.07, parent: "head", clip, opacity: so * 0.9 });
      P.path(`${g}.hl3`, smoothClosed(map(ellipsePts(icx + 3.4 * m, cy - 4.2, 0.65, 0.65, 8)), 1), { fill: pal.eyeHighlight, z: z + 0.08, parent: "head", clip, opacity: clamp(sp - 0.4) * op });
    }
    // upper lid line: thin, brownish, slightly heavier toward the outer corner, tiny flick
    const open = clamp(q * 1.6);
    const th = upper.map((_, i) => (FEATURES.lash ?? 1) * lerp(0.7, 0.55 + 1.0 * (i / (N - 1)) ** 1.3, open));
    const top = upper.map(([u, v], i) => [u, v - th[i]]);
    const last = upper[N - 1], flick = FEATURES.lash < 1 ? [last[0] + 0.3, last[1] - 0.2] : [last[0] + lerp(0.6, 1.3, open), last[1] - lerp(0.3, 0.9, open)];
    const lashPts = upper.concat([flick], top.slice().reverse());
    P.path(`${g}.lash`, mixedClosed(map(lashPts), [0, N - 1, N, lashPts.length - 1]), { fill: LID, z: z + 0.1, parent: "head", opacity: 0.92 * op });
    // soft mid-tone lash tail past the outer corner (reference: thin soft upper lash; the white stays inside the iris area)
    const tail = FEATURES.lash < 1 ? null : [upper[N - 2], last, [O[0] + 3.4, O[1] - 1.2 - 0.6 * open]];
    if (tail) P.path(`${g}.lashTail`, ribbon(map(tail), [0.9 * k, 0.8 * k, 0.15 * k]), { fill: LASH_SOFT, z: z + 0.1, parent: "head", opacity: open * op });
    if (open > 0.3) {
      // double-eyelid crease
      const crease = upper.slice(2, N - 2).map(([u, v]) => [u, v - 3.2 - 0.6 * open]);
      P.path(`${g}.crease`, ribbon(map(crease), crease.map((_, i) => (i === 0 || i === crease.length - 1 ? 0.05 : 0.35) * k)), { fill: pal.crease, z: z + 0.09, parent: "head", opacity: 0.5 * op });
      // lower lashes (outer half)
      const ll = lower.slice(5, N - 1).map(([u, v]) => [u, v + 0.3]);
      P.path(`${g}.lowerLash`, ribbon(map(ll), ll.map((_, i) => (i === 0 ? 0.05 : 0.35) * k)), { fill: pal.lowerLash, z: z + 0.09, parent: "head", opacity: 0.6 * op });
    }
  }
  drawBrows(ctx, hs);
  if (ctx.wrinkles) drawWrinkles(ctx, hs);
  if (ctx.glasses) drawGlasses(ctx, hs);
}

/** Age lines on the face surface, head-local [x, y] of the left side, mirrored; ctx.wrinkles 0..1 is their strength. */
const WRINKLES = [
  [[29, 5], [33, 3.5], [36, 0.5]], [[29.5, 9], [33.5, 10], [36.5, 12.5]], // crow's feet
  [[13, 20], [20, 23], [27.5, 20.5]], // under the eye
  [[9.5, 28], [13.5, 33], [15.5, 41]], // nose to mouth
];
// loose flesh of an old face: the jowl, the line from the corner of the mouth, the hollow under the cheekbone
const SAG = [[[27.5, 36], [25, 43], [19, 48.5]], [[12, 44], [13.4, 48], [13, 52]], [[30, 22], [26.5, 28], [25.5, 33]]];
const FOREHEAD = [[-27, 15], [-33, 12]]; // [y, half length]
function drawWrinkles(ctx, hs) {
  const { P, pal, k, wrinkles: w } = ctx, z = hs.toScreen([0, 0, 0])[2] + 0.31;
  const line = (id, pts, nx, sw) => {
    const vis = hs.facing([nx, 0, 1]);
    if (vis > 0.2) P.path(id, ribbon(pts.map(([x, y]) => { const f = faceAt(x, y), s = hs.toScreen([f.x, y, f.z]); return [s[0], s[1]]; }), pts.map((_, i) => (i === 0 || i === pts.length - 1 ? 0.1 : sw) * k)), { fill: pal.skinLine, z, parent: "head", opacity: w * clamp((vis - 0.2) / 0.3) });
  };
  WRINKLES.forEach((pts, i) => { for (const m of [-1, 1]) line(`wrinkle${i}${m > 0 ? "L" : "R"}`, pts.map(([x, y]) => [m * x, y]), m * [1.2, 1.2, 0.5, 0.35][i], 0.5); });
  if (FIG.now) SAG.forEach((pts, i) => { for (const m of [-1, 1]) line(`wrinkle.sag${i}${m > 0 ? "L" : "R"}`, pts.map(([x, y]) => [m * x, y]), m * [0.8, 0.4, 0.4][i], 0.55); });
  FOREHEAD.forEach(([y, h], i) => line(`wrinkle.forehead${i}`, [-1, -0.5, 0, 0.5, 1].map((u) => [u * h, y - 1.5 * (1 - u * u)]), 0, 0.55));
}

function drawGlasses(ctx, hs) {
  const { P, pal, k } = ctx, col = pal.glasses ?? "#3A3136", out = { parent: "head" };
  const put = (id, pts, closed, vis) => vis > 0.06 && P.path(id, closed ? smoothClosed(pts, 1) : smoothOpen(pts, 0.8), { stroke: col, sw: 1.9 * k, fill: "none", opacity: clamp((vis - 0.06) / 0.12), ...out, z: hs.toScreen([0, 8, 46])[2] + 3 });
  const scr = (q) => { const s = hs.toScreen(q); return [s[0], s[1]]; }, x0 = FEATURES.apart ?? 22, gE = FEATURES.eye ? 1.06 : 1;
  for (const m of [-1, 1]) {
    const fr = surfaceFrame([m * x0, 10, 43], [m * 0.22, 0, 1], m), vis = hs.facing(fr.n), id = m > 0 ? "L" : "R";
    const rim = ellipsePts(0, 0, 13.8 * gE, 11.6 * gE, 18).map(([u, v]) => scr(fr.at(u, v)));
    if (vis > 0.06) P.path(`glasses${id}.lens`, smoothClosed(rim, 1), { fill: "#FFFFFF", opacity: 0.14, ...out, z: hs.toScreen([0, 8, 46])[2] + 2.9 });
    put(`glasses${id}`, rim, true, vis);
    // the arm runs back to the ear on the camera's side
    const side = hs.facing([m, 0, 0.25]);
    if (side > 0.1 && hs.facing([0, 0, 1]) > -0.3) put(`glasses${id}.arm`, [fr.at(13.8, -2), [m * 41, 6, 18], [m * 41.5, 7, -6]].map(scr), false, side);
  }
  put("glasses.bridge", [[-8.5, 9, 47], [0, 6.5, 50.5], [8.5, 9, 47]].map(scr), false, hs.facing([0, 0, 1]));
}

function drawBrows(ctx, hs) {
  const { pose: p, P, pal, k } = ctx;
  for (const side of ["R", "L"]) {
    const m = side === "R" ? -1 : 1;
    const fr = surfaceFrame([m * (FEATURES.eye ? (FEATURES.apart ?? 22) - 0.5 : 20), -17.5 - (EYE() - 1) * 9, 40], [m * 0.3, -0.12, 1], m);
    const vis = hs.facing(fr.n);
    if (vis < 0.1) continue;
    const g = 1.5 * (FEATURES.browMove ?? 1), r = g * p[`brow.raise.${side}`], inn = g * p[`brow.inner.${side}`], fu = g * p["brow.furrow"]; // ×1.5 so expressions differ visibly
    const pts = [
      [-8.5 - fu * 2.2, 1.4 - r * 5 - inn * 5.5 + fu * 2.4],
      [-2.5, -0.5 - r * 5.2 - inn * 2.6 + fu * 1.2],
      [4, -1.5 - r * 5 - inn * 0.4],
      [10.5, 0.8 - r * 4.4 + inn * 1.2],
    ];
    const z = hs.toScreen([0, 0, 0])[2] + 0.32; // over the bang shadow (zc+0.3), under the bangs (reference: thin brows half hidden by the fringe)
    const bp = onFace(hs, fr, pts, -0.3), bo = clamp((vis - 0.1) / 0.2);
    P.path(`brow${side}`, ribbon(bp, [0.6 * k, 0.6 * k, 0.45 * k, 0.1 * k].map((v) => v * (FEATURES.brow ?? 1))), { fill: FEATURES.brow ? pal.brow : BROW, z, parent: "head", opacity: (FEATURES.brow ? 1 : 0.75) * bo });
  }
}
