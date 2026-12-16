// Skeleton: pelvis, spine, shoulders, two-bone IK arms and legs with joint limits, head transform.
import { add, sub, mul, mv, mm, rotYXZ, norm } from "../engine/math.js";
import { pushOutOfBody, BODY } from "./volumes.js";
import { FIG, FIGURES } from "./figure.js";
import { solveTwoBone } from "../engine/ik.js";

// headOffset z -9: the neck axis sits 9 head units in front of the head centre (reference side view)
export const REST = {
  pelvisY: -305, hipW: 21, waistY: -350, chestY: -402, neckY: -446, pivotY: -477,
  shoulderW: 42, shoulderY: -434, upperArm: 102, foreArm: 82, thigh: 182, shin: 152, ankleH: 12, legExtra: 44, hipZ: -12,
  headOffset: [0, -46, -9], headScale: 0.70,
};
// Body-shape multipliers (1 = authored Zara). applyShape() rewrites REST; clothing.js reads SHAPE for widths.
// shortcut: one global shape for every character on the page; move into the character ctx when two differ.
export const SHAPE_KEYS = { height: [1, 0.75, 1.25], head: [1, 0.75, 1.5], shoulders: [1, 0.8, 1.25], weight: [1, 0.75, 1.5], bust: [1, 0.3, 1.8], waist: [1, 0.8, 1.4], hips: [1, 0.8, 1.4], thighs: [1, 0.8, 1.5], arms: [1, 0.8, 1.5], size: [1, 0.5, 1.2] };
export const SHAPE = Object.fromEntries(Object.entries(SHAPE_KEYS).map(([k, [d]]) => [k, d]));
const BASE = { ...REST };
/** figure: spec.figure ("adult" | "child"), missing = the first rig body; wide = how far the hem stands off the hips (hands stay outside). */
export function applyShape(s = {}, body = "female", figure = null, wide = 0, stoop = 0) {
  BODY.type = body; FIG.now = figure && FIGURES[figure === "child" ? "child" : body]; FIG.wide = wide; FIG.stoop = FIG.now ? stoop : 0;
  for (const k in SHAPE_KEYS) { const [d, lo, hi] = SHAPE_KEYS[k]; SHAPE[k] = Math.min(hi, Math.max(lo, +(s[k] ?? d))); }
  const L = SHAPE.height;
  Object.assign(REST, BASE);
  if (FIG.now) {
    Object.assign(REST, FIG.now.rest);
    REST.thigh *= L; REST.shin *= L; REST.legExtra = REST.thigh + REST.shin - 290;
    REST.pivotY += 10 * FIG.stoop; REST.shoulderY += 5 * FIG.stoop; // a bent back: the head sinks between rounded shoulders, seen from the front too
    REST.headScale = BASE.headScale * SHAPE.head; REST.shoulderW *= (1 - 0.06 * FIG.stoop) * SHAPE.shoulders * (1 + (SHAPE.weight - 1) * 0.4);
    REST.hipW *= 1 + (SHAPE.hips * SHAPE.weight - 1) * 0.7;
    return SHAPE;
  }
  REST.thigh = BASE.thigh * L; REST.shin = BASE.shin * L;
  REST.legExtra = BASE.legExtra + (BASE.thigh + BASE.shin) * (L - 1); // pelvis rises with the legs so feet stay on the ground
  REST.headScale = BASE.headScale * SHAPE.head;
  REST.shoulderW = BASE.shoulderW * SHAPE.shoulders;
  REST.pivotY = BASE.pivotY + (body === "male" ? 7 : 0); // a thicker, shorter neck
  REST.hipW = BASE.hipW * (1 + (SHAPE.hips * SHAPE.weight - 1) * 0.8);
  return SHAPE;
}
// arm length the pose arm.x/y/z values were authored for (gestures.js divides contact targets by armK())
export const ARM0 = 198;
export const armK = () => (REST.upperArm + REST.foreArm) / ARM0;
export const LIMITS = { elbow: { minBend: 2, maxBend: 150 }, knee: { minBend: 1, maxBend: 150 } };

/** Returns joints in body-local space (before body yaw) plus IK diagnostics. */
export function skeleton(p) {
  const R = REST, diag = [];
  // legExtra lifts the whole upper body (rest coordinates stay as authored) for ~6.5-head anime proportions
  // body.back moves the pelvis back (sitting onto a seat) while the ankle targets stay put, so planted feet do not slide
  const pelvis = [p["body.hipShift"], R.pelvisY - R.legExtra + p["body.crouch"] - p["body.lift"], -p["body.back"]];
  const rot = (w) => rotYXZ(p["body.twist"] * w, p["body.leanFwd"] * w, p["body.lean"] * w);
  const Mu = rot(1);
  const U = (q, w = 1) => add(pelvis, mv(w === 1 ? Mu : rot(w), sub(q, [0, R.pelvisY, 0])));
  const br = p["body.breath"];
  const j = { pelvis, Mu, U, rot };
  const MuT = [Mu[0], Mu[3], Mu[6], Mu[1], Mu[4], Mu[7], Mu[2], Mu[5], Mu[8]];
  const toRest = (q) => add(mv(MuT, sub(q, pelvis)), [0, R.pelvisY, 0]); // body-local -> rest (inverse of U with full spine weight)
  j.toRest = toRest;
  j.waist = U([0, R.waistY, 0], 0.45);
  j.chest = U([0, R.chestY, 2], 0.85);
  j.neckBase = U([0, R.neckY - br * 0.6, 0]);
  j.headPivot = U([0, R.pivotY - br * 0.6, 1 + 9 * (FIG.stoop || 0)]);
  for (const s of ["L", "R"]) {
    const m = s === "L" ? 1 : -1;
    const sh = U([m * R.shoulderW, R.shoulderY - p[`shoulder.${s}`] - br * 1.3, 6 * (FIG.stoop || 0)]);
    // arm targets are authored for a 198-long arm (ARM0); scale them so poses keep the same bend at any arm length
    const ak = ((R.upperArm + R.foreArm) / ARM0) * (FIG.now ? 0.975 : 1);
    let target = add(sh, mv(Mu, mul([p[`arm.${s}.x`], p[`arm.${s}.y`], p[`arm.${s}.z`]], ak)));
    // pole leans down so raised-forward arms keep the elbow low (no effect when the arm hangs: y is along the bone)
    const pole = mv(Mu, norm([m * p[`arm.${s}.elbowOut`], 0.7, -1]));
    let a = solveTwoBone(sh, target, R.upperArm, R.foreArm, pole, LIMITS.elbow);
    // collision constraint: the hand (centre ~12 past the wrist, ~9 thick) may touch the torso/skirt but never sink in
    for (let it = 0; it < 3; it++) {
      const hc = add(a.end, mul(norm(sub(a.end, a.mid)), 12)), rest = toRest(hc), out = pushOutOfBody(rest, 12);
      if (out === rest) break;
      target = add(target, mv(Mu, sub(out, rest)));
      a = solveTwoBone(sh, target, R.upperArm, R.foreArm, pole, LIMITS.elbow);
    }
    if (!a.reached) diag.push(`arm.${s}: target ${a.clampedBy === "reach" ? "out of reach" : "too close"} (bend ${a.bend.toFixed(0)}°)`);
    j[`shoulder${s}`] = sh; j[`elbow${s}`] = a.mid; j[`wrist${s}`] = a.end; j[`armTarget${s}`] = target;

    const hip = add(pelvis, [m * R.hipW, 5, R.hipZ]);
    const ankleT = [hip[0] + p[`leg.${s}.x`], -p[`leg.${s}.y`] - p["body.lift"], p[`leg.${s}.z`] + R.hipZ];
    const l = solveTwoBone(hip, ankleT, R.thigh, R.shin, [0, 0, 1], LIMITS.knee);
    if (!l.reached && l.clampedBy === "bend") diag.push(`leg.${s}: target too close`);
    j[`hip${s}`] = hip; j[`knee${s}`] = l.mid; j[`ankle${s}`] = l.end;
  }
  const S = R.headScale, Hm = mm(mm(Mu, rotYXZ(p["head.yaw"], p["head.pitch"], p["head.roll"])), [S, 0, 0, 0, S, 0, 0, 0, S]);
  j.head = { Hm, center: add(j.headPivot, mv(Hm, R.headOffset)) };
  j.diag = diag;
  return j;
}
