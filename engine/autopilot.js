// Autopilot (priority 6) and idle (priority 7): seeded blinks, saccades, breathing, micro head motion.
// Events are generated once from the seed, so any time t gives the same answer.
import { rng, noise1, smooth, clamp } from "./math.js";

export const BLINKS = {
  natural: [[0, 0], [0.06, 1], [0.1, 1], [0.19, 0]],
  half: [[0, 0], [0.07, 0.55], [0.12, 0.55], [0.22, 0]],
  double: [[0, 0], [0.05, 1], [0.08, 1], [0.15, 0], [0.24, 0], [0.29, 1], [0.32, 1], [0.41, 0]],
  long: [[0, 0], [0.08, 1], [0.45, 1], [0.6, 0]],
};
export function blinkValue(type, dt) {
  const k = BLINKS[type];
  if (dt <= 0 || dt >= k[k.length - 1][0]) return 0;
  for (let i = 1; i < k.length; i++) if (dt <= k[i][0]) return k[i - 1][1] + (k[i][1] - k[i - 1][1]) * smooth((dt - k[i - 1][0]) / (k[i][0] - k[i - 1][0]));
  return 0;
}

/** Plan blink and saccade events for [0, duration]. */
export function planAutopilot(seed, duration, { blinkMin = 2, blinkMax = 6, saccades = true } = {}) {
  const r = rng(seed), blinks = [], sacc = [];
  for (let t = 0.6 + r() * 1.2; t < duration; t += blinkMin + r() * (blinkMax - blinkMin)) {
    const x = r();
    blinks.push({ at: t, type: x < 0.72 ? "natural" : x < 0.84 ? "double" : x < 0.94 ? "half" : "long" });
  }
  if (saccades) for (let t = 0.3; t < duration; t += 0.45 + r() * 1.1) sacc.push({ at: t, x: (r() * 2 - 1) * 0.16, y: (r() * 2 - 1) * 0.1 });
  return { blinks, sacc };
}

// gaze at time t: hold, then a quick 50 ms eased jump (zero speed at both ends) to the next saccade target
function gazeAt(plan, t) {
  let x = 0, y = 0;
  for (let i = 0; i < plan.sacc.length; i++) {
    const s = plan.sacc[i];
    if (s.at > t) break;
    const prev = plan.sacc[i - 1] || { x: 0, y: 0 }, k = clamp((t - s.at) / 0.05), u = k * k * k * (k * (k * 6 - 15) + 10);
    x = prev.x + (s.x - prev.x) * u; y = prev.y + (s.y - prev.y) * u;
  }
  return { x, y };
}

export function autopilotPose(plan, t, seed, extraBlinks = []) {
  let blink = 0;
  for (const b of plan.blinks.concat(extraBlinks)) if (t >= b.at && t < b.at + 0.7) blink = Math.max(blink, blinkValue(b.type, t - b.at));
  const { x: gx, y: gy } = gazeAt(plan, t);
  // the head follows the eyes: the gaze averaged over the last 0.1-0.5 s turns each jump into a slow drift (6 deg per gaze unit)
  let lag = 0;
  for (let i = 0; i < 9; i++) lag += gazeAt(plan, t - 0.1 - i * 0.05).x / 9;
  lag *= 6;
  return { "eye.blink": blink, "gaze.x": gx, "gaze.y": gy, "head.yaw": lag + 1.6 * noise1(seed + 11, t * 0.35), "head.pitch": 1.2 * noise1(seed + 12, t * 0.3), "head.roll": 1.0 * noise1(seed + 13, t * 0.25) };
}

export function idlePose(t, seed) {
  const br = Math.sin((t / 3.8) * Math.PI * 2);
  // weight shift: hold on one leg, ease across, hold on the other (tanh of a slow sine); the hips lead,
  // the chest leans back the other way a beat later (contrapposto), then the head and shoulders settle
  const wt = (d) => Math.tanh(2.2 * Math.sin((t - d) * 0.7));
  const hip = 6 * wt(0) + 3 * noise1(seed + 21, t * 0.35), chest = wt(0.3), head = wt(0.55);
  return {
    "body.breath": br, "body.hipShift": hip, "body.lean": -2.2 * chest + 1 * noise1(seed + 22, t * 0.3), "head.roll": 1.5 * head + 1.2 * noise1(seed + 25, t * 0.4), "head.yaw": 3 * noise1(seed + 26, t * 0.25),
    "arm.L.x": 1.5 * br, "arm.R.x": -1.5 * br, "arm.L.z": 3 * noise1(seed + 23, t * 0.3), "arm.R.z": 3 * noise1(seed + 24, t * 0.3),
    "shoulder.L": 0.6 * br - 0.4 * chest, "shoulder.R": 0.6 * br + 0.4 * chest,
  };
}
