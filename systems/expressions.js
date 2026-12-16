// 20 rig-driven expression presets (face controls, not image swaps). L/R keys allow asymmetry.
import { SCHEMA } from "../engine/pose.js";

const both = (key, v) => ({ [`${key}.L`]: v, [`${key}.R`]: v });
const E = (...parts) => Object.assign({}, ...parts);

export const EXPRESSIONS = {
  neutral: {},
  happy: E(both("eye.lower", 0.5), both("mouth.smile", 0.95), both("brow.raise", 0.3), both("eye.open", 0.9), { "mouth.open": 0.16, "mouth.teethU": 0.5, "mouth.width": 1.05, "eye.sparkle": 1.3, "fx.blush": 0.35 }),
  laughing: E(both("eye.happy", 1), both("eye.open", 0.1), both("mouth.smile", 1), both("brow.raise", 0.35), both("brow.inner", 0.25), { "mouth.open": 0.7, "mouth.width": 1.15, "mouth.teethU": 0.7, "mouth.tongue": 0.35, "fx.blush": 0.55 }),
  sad: E(both("brow.inner", 0.9), both("brow.raise", -0.1), both("eye.lid", -0.6), both("eye.open", 0.8), both("mouth.smile", -0.55), { "eye.sparkle": 0.7, "mouth.width": 0.85 }),
  crying: E(both("brow.inner", 1), both("eye.lid", -0.7), both("eye.open", 0.55), both("eye.lower", 0.3), both("mouth.smile", -0.8), { "mouth.open": 0.35, "mouth.width": 1.1, "mouth.teethU": 0.3, "fx.tears": 1, "eye.sparkle": 1.3 }),
  angry: E(both("brow.inner", -1), both("brow.raise", -0.2), both("eye.lid", 0.7), both("eye.lower", 0.25), both("mouth.smile", -0.5), { "brow.furrow": 0.8, "mouth.press": 0.6, "eye.pupil": 0.85, "mouth.width": 0.85 }),
  furious: E(both("brow.inner", -1), both("brow.raise", -0.3), both("eye.lid", 0.9), both("eye.lower", 0.3), both("mouth.smile", -0.6), { "brow.furrow": 1, "mouth.open": 0.45, "mouth.teethU": 1, "mouth.teethL": 1, "mouth.width": 1.2, "fx.anger": 1, "eye.iris": 0.85, "eye.pupil": 0.7, "eye.sparkle": 0.3 }),
  surprised: E(both("eye.open", 1.3), both("brow.raise", 1), both("brow.inner", 0.4), { "mouth.open": 0.36, "mouth.round": 1, "mouth.width": 0.6, "eye.iris": 0.82, "eye.pupil": 0.8 }),
  confused: { "brow.raise.L": 0.8, "brow.inner.R": -0.6, "brow.raise.R": -0.3, "eye.open.R": 0.75, "eye.open.L": 1.05, "mouth.smile.L": -0.3, "mouth.smile.R": 0.15, "mouth.width": 0.8, "fx.sweat": 0.6 },
  curious: E(both("brow.raise", 0.5), both("brow.inner", 0.3), both("eye.open", 1.22), both("mouth.smile", 0.2), { "eye.sparkle": 1.45, "mouth.round": 0.4, "mouth.open": 0.12, "mouth.width": 0.7 }),
  embarrassed: E(both("brow.inner", 0.7), both("eye.open", 0.8), both("eye.lower", 0.3), both("mouth.smile", 0.15), { "fx.blush": 1, "mouth.width": 0.8, "fx.sweat": 0.7, "gaze.x": 0.45, "gaze.y": 0.35 }),
  shy: E(both("brow.inner", 0.45), both("eye.open", 0.7), both("eye.lower", 0.35), both("mouth.smile", 0.9), { "fx.blush": 0.85, "mouth.width": 0.85, "gaze.y": 0.55, "gaze.x": -0.3 }),
  fearful: E(both("eye.open", 1.25), both("brow.inner", 1), both("brow.raise", 0.7), both("mouth.smile", -0.5), { "eye.iris": 0.78, "eye.pupil": 0.7, "mouth.open": 0.3, "mouth.width": 1.15, "mouth.teethU": 0.6, "mouth.teethL": 0.6, "fx.gloom": 0.8, "fx.sweat": 0.5 }),
  worried: E(both("brow.inner", 0.9), both("brow.raise", 0.2), both("eye.lid", -0.4), both("mouth.smile", -0.55), { "mouth.width": 0.8, "fx.sweat": 0.4 }),
  sleepy: E(both("eye.open", 0.3), both("eye.lid", -0.2), both("brow.raise", -0.3), { "mouth.open": 0.1, "mouth.round": 0.3, "eye.sparkle": 0.5 }),
  smug: E(both("eye.open", 0.62), both("eye.lower", 0.3), { "brow.raise.L": 0.4, "brow.raise.R": -0.1, "mouth.smile.L": 1, "mouth.smile.R": 0.25, "eye.sparkle": 1.1, "gaze.x": 0.25 }),
  determined: E(both("brow.inner", -0.6), both("eye.lid", 0.5), both("eye.open", 0.92), both("mouth.smile", 0.15), { "brow.furrow": 0.4, "mouth.press": 0.5, "eye.sparkle": 1.4 }),
  disgusted: E(both("brow.inner", -0.4), both("eye.lower", 0.6), both("eye.open", 0.7), { "brow.furrow": 0.6, "mouth.smile.R": -0.6, "mouth.smile.L": -0.2, "mouth.width": 0.9, "mouth.open": 0.15, "mouth.teethU": 0.5, "fx.gloom": 0.3 }),
  suspicious: E(both("eye.open", 0.55), both("eye.lower", 0.45), both("eye.lid", 0.3), { "brow.raise.L": -0.4, "brow.raise.R": 0.3, "gaze.x": 0.6, "mouth.smile.L": -0.2, "mouth.width": 0.75, "mouth.press": 0.5 }),
  excited: E(both("eye.open", 1.3), both("brow.raise", 0.7), both("mouth.smile", 1), { "eye.sparkle": 1.6, "mouth.open": 0.6, "mouth.width": 1.1, "mouth.teethU": 0.6, "mouth.tongue": 0.3, "fx.blush": 0.6 }),
};
/** Figures play these three further: on the larger faces the first versions were too close to neutral. */
export const FIGURE_EXPRESSIONS = {
  sad: E(both("brow.inner", 1), both("brow.raise", 0.1), both("eye.lid", -0.9), both("eye.open", 0.66), both("eye.lower", 0.15), both("mouth.smile", -1), { "eye.sparkle": 1.2, "mouth.width": 1.25, "gaze.y": 0.5 }),
  fearful: E(both("eye.open", 1.35), both("brow.inner", 1), both("brow.raise", 0.75), both("mouth.smile", -0.95), { "eye.iris": 0.7, "eye.pupil": 0.6, "mouth.open": 0.34, "mouth.width": 1.4, "mouth.teethU": 0.9, "mouth.teethL": 0.9, "fx.gloom": 0.8, "fx.sweat": 1 }),
  smug: E(both("eye.open", 0.5), both("eye.lower", 0.45), { "brow.raise.L": 0.95, "brow.raise.R": -0.35, "brow.inner.R": -0.35, "mouth.smile.L": 1, "mouth.smile.R": -0.1, "mouth.width": 1.3, "eye.sparkle": 1.1, "gaze.x": 0.55 }),
};
export const EXPRESSION_NAMES = Object.keys(EXPRESSIONS);
// every key any expression may touch (others stay with lower layers)
export const FACE_KEYS = [...new Set(Object.values(EXPRESSIONS).flatMap(Object.keys))].filter((k) => !k.startsWith("gaze."));
export const GAZE_KEYS = ["gaze.x", "gaze.y"];

/** Face parameters for an expression at an intensity (0..1, may exceed 1 slightly). */
export function expressionParams(name, intensity = 1, figure = false) {
  const preset = (figure && FIGURE_EXPRESSIONS[name]) || EXPRESSIONS[name];
  if (!preset) throw new Error(`unknown expression "${name}" (have: ${EXPRESSION_NAMES.join(", ")})`);
  const out = {};
  for (const k of FACE_KEYS.concat(GAZE_KEYS)) {
    const d = SCHEMA[k][0], v = preset[k] ?? d;
    out[k] = d + (v - d) * intensity;
  }
  return out;
}
