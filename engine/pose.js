// Pose = flat object { "head.yaw": 12, "hand.L.pose": "wave", ... }.
// The schema gives every numeric key a default and hard limits (the "hard constraints" layer).
import { lerp, clamp } from "./math.js";

const S = {};
const def = (k, d, lo, hi) => { S[k] = [d, lo, hi]; };
// root and body (body-local units: 1 head ~ 105 units, ground at y = 0)
def("root.x", 0, -1e5, 1e5); def("root.y", 0, -1e5, 1e5); def("root.scale", 1, 0.05, 20);
def("body.yaw", 0, -180, 180); def("body.lean", 0, -25, 25); def("body.leanFwd", 0, -20, 30);
def("body.twist", 0, -35, 35); def("body.crouch", 0, 0, 200); def("body.back", 0, -300, 300); def("body.breath", 0, -1, 1);
def("body.squash", 0, -0.25, 0.25); def("body.hipShift", 0, -20, 20); def("body.lift", 0, 0, 400);
for (const s of ["L", "R"]) {
  def(`shoulder.${s}`, 0, -8, 14);
  // hand target: offset from the shoulder in torso space; A-pose-ish relaxed default
  // arm.x 22: hands clear the A-line skirt at rest
  def(`arm.${s}.x`, s === "L" ? 22 : -22, -200, 200); def(`arm.${s}.y`, 194, -200, 200); def(`arm.${s}.z`, 8, -200, 200);
  def(`arm.${s}.elbowOut`, 0.35, -1, 1);
  // roll -65: back of the hand turned toward the camera when the arm hangs, so the fingers read as a row
  def(`hand.${s}.roll`, -65, -180, 180); def(`hand.${s}.bend`, 0, -70, 70); def(`hand.${s}.side`, 0, -40, 40);
  def(`hand.${s}.mix`, 1, 0, 1);
  // ankle target: x/z offset from under the hip, y = ankle height above the ground (12 = standing)
  def(`leg.${s}.x`, s === "L" ? 2 : -2, -200, 200); def(`leg.${s}.y`, 12, -60, 300); def(`leg.${s}.z`, 0, -200, 200);
  def(`foot.${s}.pitch`, 0, -60, 60);
  def(`eye.open.${s}`, 1, 0, 1.35); def(`eye.lid.${s}`, 0, -1, 1); def(`eye.lower.${s}`, 0, 0, 1);
  def(`eye.happy.${s}`, 0, 0, 1);
  def(`brow.raise.${s}`, 0, -1, 1); def(`brow.inner.${s}`, 0, -1, 1);
  def(`mouth.smile.${s}`, 0, -1, 1);
}
def("head.yaw", 0, -80, 80); def("head.pitch", 0, -30, 30); def("head.roll", 0, -25, 25);
def("gaze.x", 0, -1, 1); def("gaze.y", 0, -1, 1);
def("eye.blink", 0, 0, 1); def("eye.pupil", 1, 0.6, 1.4); def("eye.sparkle", 1, 0, 1.6); def("eye.iris", 1, 0.7, 1.15);
def("brow.furrow", 0, 0, 1);
def("mouth.open", 0, 0, 1); def("mouth.width", 1, 0.4, 1.4); def("mouth.round", 0, 0, 1);
def("mouth.teethU", 0, 0, 1); def("mouth.teethL", 0, 0, 1); def("mouth.tongue", 0, 0, 1); def("mouth.press", 0, 0, 1);
def("fx.blush", 0.15, 0, 1); def("fx.tears", 0, 0, 1); def("fx.sweat", 0, 0, 1); def("fx.anger", 0, 0, 1); def("fx.gloom", 0, 0, 1);
def("hair.wind", 0, 0, 1);
export const SCHEMA = S;
export const STRING_KEYS = { "hand.L.pose": "relaxed", "hand.R.pose": "relaxed" };

export function defaultPose() {
  const p = {};
  for (const k in S) p[k] = S[k][0];
  Object.assign(p, STRING_KEYS);
  return p;
}

// Hard constraints: clamp every numeric key to its schema range; report what was corrected.
export function clampPose(p) {
  const corrections = [];
  for (const k in S) {
    const v = p[k];
    if (typeof v !== "number" || !Number.isFinite(v)) { corrections.push(`${k}: invalid ${v} -> default`); p[k] = S[k][0]; continue; }
    const c = clamp(v, S[k][1], S[k][2]);
    if (c !== v) { corrections.push(`${k}: ${v.toFixed(2)} clamped to ${c}`); p[k] = c; }
  }
  return corrections;
}

/**
 * Compose layers onto a base pose. Layer: { priority (1 = highest), mode: "override"|"additive", weight, pose }.
 * Lower priority layers are applied first so that higher ones win. Strings blend via `<key>.from` + `.mix`.
 */
export function compose(base, layers) {
  const p = { ...base };
  const sorted = layers.slice().sort((a, b) => b.priority - a.priority || (a.order ?? 0) - (b.order ?? 0));
  for (const L of sorted) {
    const w = L.weight ?? 1;
    if (w <= 0) continue;
    for (const k in L.pose) {
      const v = L.pose[k];
      if (typeof v === "string") {
        if (w >= 1) { p[k] = v; p[k + ".from"] = undefined; }
        else if (p[k] !== v) { p[k + ".from"] = p[k]; p[k] = v; p[k.replace(".pose", ".mix")] = w; }
        continue;
      }
      if (L.mode === "additive") p[k] = (p[k] ?? 0) + v * w;
      else p[k] = lerp(p[k] ?? v, v, w);
    }
  }
  return p;
}
