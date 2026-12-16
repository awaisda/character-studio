// Head: places the designed head part (face shape, hair, nose) in the rig; neck capsule and the jaw's shadow on it.
import { hull, clamp, lerp, mv, norm, add } from "../engine/math.js";
import { headParts, mapPath, hairChains } from "../parts/head.js";
import { smoothClosed, smoothOpen, capsule, LINE } from "../engine/drawlist.js";
import { headSpace } from "./frame.js";
import { BODY } from "./volumes.js";
import { FIG } from "./figure.js";

const NECK_W = () => (BODY.type === "male" ? 1.32 : 1);

// The look comes from the designed, measured head part (parts/head.js): face shape, hair, nose. The rig only places it:
// the head matrix is split into a camera-relative yaw and pitch (fed to the part) and a screen roll (applied here).
export function drawHead(ctx) {
  const { P, pal, k, skel } = ctx, hs = headSpace(ctx), Hm = ctx.headXf.Hm;
  const M = (v) => mv(ctx.viewM, mv(Hm, v)), S = Math.hypot(Hm[0], Hm[3], Hm[6]);
  const f = norm(M([0, 0, 1])), u = norm(M([0, 1, 0]));
  const pitch = Math.asin(clamp(-u[2], -1, 1)), roll = Math.atan2(-u[0], u[1]);
  const fx = f[0] * Math.cos(roll) + f[1] * Math.sin(roll), yaw = Math.atan2(fx * Math.cos(pitch), f[2]);
  // baked hair physics: body-local offsets -> head-local (part) units through the inverse head matrix (Hm is rotation * S)
  const ph = ctx.phys?.hair, offsets = ph && {}, toHead = (v) => mv([Hm[0], Hm[3], Hm[6], Hm[1], Hm[4], Hm[7], Hm[2], Hm[5], Hm[8]], v).map((x) => x / (S * S));
  if (ph) for (const [n, pts] of Object.entries(hairChains())) offsets[n] = pts.map((_, j) => toHead(ph(`${n}.${j}`)));
  const D = 180 / Math.PI, items = headParts(yaw * D, pal, { pitch: pitch * D, rig: true, offsets, beard: ctx.beard, fig: !!FIG.now });
  // part units -> screen: part origin is head-local (0, 6, 0) (eye line on the neck axis)
  const O = hs.toScreen([0, 6, 0]), cr = Math.cos(roll) * S * k, sr = Math.sin(roll) * S * k;
  const scr = (d) => mapPath(d, (x, y) => [O[0] + x * cr - y * sr, O[1] + x * sr + y * cr]);
  const depth = (q) => hs.toScreen([q[0], q[1] + 6, q[2]])[2];
  const zc = hs.toScreen([0, 0, 0])[2], back = Math.abs(yaw * D) > 100;
  // hair mass: behind the torso while the face is toward the camera, over the neck and body from behind
  const zBack = back ? zc + 3 : Math.min(depth([0, 30, -40]), ctx.toScreen(skel.waist)[2] - 8);
  const chestFront = ctx.toScreen(add(skel.chest, [0, 0, 26]))[2];
  const zn = neckZ(ctx, hs);
  let clipN = 0;
  items.forEach((it, i) => {
    let z;
    if (it.id === "nape") z = zn + 0.01;
    else if (it.id === "face.back") z = zn - 0.01; // from behind, the neck stands before the chin
    else if (!back && ctx.spec.head.ears && /^hair\.(curtain|shell)/.test(it.id)) z = zn + 0.02 + i * 1e-4; // short or tied hair ends on the neck, not behind it
    else if (!back && it.near) z = zn + 0.03 + i * 1e-4;
    else if (/^hair\.(curtain|nape|shell|tail)/.test(it.id)) z = zBack + i * 1e-4;
    else if (it.id.startsWith("hair.side")) z = it.layer === "behind" ? (back ? depth(it.at) : zBack + 0.01 + i * 1e-4) : Math.max(depth(it.at) + 2, back ? -1e9 : chestFront + 1) + i * 1e-4;
    else if (it.id.startsWith("hair.fringe")) z = depth(it.at) + 2 + i * 1e-4;
    else if (it.id.startsWith("hair.shine")) z = zc + 60 * S + i * 1e-4;
    else if (it.id === "face") z = zc;
    else z = zc + 0.2 + i * 1e-3; // hairline, nose
    const opt = { fill: it.fill || "none", z, parent: it.id.startsWith("hair.") ? "hair" : "head", opacity: it.opacity };
    // part line widths are in head units: scale with the head, a little heavier than the sheet so they hold at video size
    if (it.stroke) { opt.stroke = it.stroke; opt.sw = ((it.sw || 1) * S * k * 1.3) / LINE; }
    if (it.clip) { const c = `${it.id}.clip${clipN++}`; P.clip(c, scr(it.clip), "head"); opt.clip = c; }
    P.path(it.id, scr(it.d), opt);
  });
}

// never above the face: when the head tips forward (sit, nod) the neck capsule would cover the chin
// ...and under the shirt collar/tie: its rounded end showed on top of the collar
const neckZ = (ctx, hs) => Math.min(Math.min(ctx.toScreen(ctx.skel.neckBase)[2], ctx.toScreen(ctx.skel.headPivot)[2]) - 1, hs.toScreen([0, 0, 0])[2] - 0.5, ctx.toScreen(ctx.skel.waist)[2] - 3 + (ctx.spec.head.ears && facesAway(ctx) ? -0.2 : 0.025)); // no long hair hides its lower end from behind
const facesAway = (ctx) => mv(ctx.viewM, mv(ctx.skel.Mu, [0, 0, 1]))[2] < -0.05;

export function drawNeck(ctx) {
  const { P, pal, k, skel } = ctx, hs = headSpace(ctx);
  const a = ctx.toScreen(skel.neckBase), b = ctx.toScreen(skel.headPivot);
  const z = neckZ(ctx, hs) - (FIG.now ? 0.06 : 0); // figures: the neck stands inside the collar, the cloth lies over its base; slim: reference neck ~1/4 of the face width
  if (FIG.now) {
    // a neck with a soft waist that widens into the shoulders; only its two sides are lines
    const [w1, w2, w3] = FIG.now.neck, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, n = [-dy / l, dx / l], S = ctx.spec.shape?.weight ?? 1, fat = 1 + (S - 1) * 0.5;
    const row = (u, w) => [a[0] + dx * u, a[1] + dy * u, w * k * fat], R = [row(1.25, w1), row(0.8, w1), row(0.35, w2), row(0, lerp(w2, w3, 0.35)), row(-0.3, w3)];
    const L = R.map(([x, y, w]) => [x + n[0] * w, y + n[1] * w]), Q = R.map(([x, y, w]) => [x - n[0] * w, y - n[1] * w]);
    P.path("neck", smoothClosed([...L, ...Q.slice().reverse()], 0.8), { fill: pal.skin, z, parent: "body" });
    P.clip("neck.clip", smoothClosed([...L, ...Q.slice().reverse()], 0.8), "body");
    for (const [id, q] of [["L", L], ["R", Q]]) P.path(`neck.side${id}`, smoothOpen(q, 0.9), { stroke: pal.faceLine || pal.line, sw: 1.1 * k, z: z + 0.02, parent: "body" });
  } else P.path("neck", capsule([a[0], a[1]], [b[0], b[1]], 10.6 * NECK_W() * k, 9.8 * NECK_W() * k), { fill: pal.skin, stroke: pal.faceLine || pal.line, sw: 0.9 * k, z, parent: "body" });
  if (ctx.spec.head.ears && facesAway(ctx)) return;
  // shadow cast by the jaw onto the neck
  const jaw = [[-9, 54, 20], [0, 58, 27], [9, 54, 20], [8, 66, 16], [0, 70, 19], [-8, 66, 16]].map((p) => { const s = hs.toScreen(p); return [s[0], s[1]]; });
  P.path("neck.shadow", smoothClosed(hull(jaw.map(([x, y]) => (FIG.now ? [b[0] + (x - b[0]) * 2.2, y] : [x, y]))), 1), { fill: pal.skinShadow, z: z + (FIG.now ? 0.01 : 0.05), parent: "body", clip: FIG.now ? "neck.clip" : undefined });
}
