// Figures: body data for woman, man and child (spec.figure). Drawn from general proportions, no picture behind them.
// Torso rows [y, half-width, back depth, spine weight, front depth]; limb rows [t, radius], t 0..0.5 upper bone, 0.5..1 lower bone.
// The neck runs down into sloped shoulders, so there is no flat board under a thin neck.
import { clamp, lerp } from "../engine/math.js";

export const FIGURES = {
  female: {
    rest: { shoulderW: 33.5, shoulderY: -422, upperArm: 93, foreArm: 75, hipW: 20, pivotY: -474, thigh: 178, shin: 150 }, neck: [10.6, 10.4, 14.5], foot: 0.86, hand: 0.94,
    torso: [[-458, 12.5, 10, 1, 8], [-450, 20, 14, 1, 12], [-443, 30, 18, 1, 17], [-434, 37, 21, 1, 23], [-418, 39, 23, 1, 31], [-402, 37.5, 23, 0.9, 34], [-386, 33.5, 19, 0.8, 28], [-368, 28.5, 16, 0.6, 22.5], [-350, 27.5, 15.5, 0.45, 21.5], [-330, 33, 21, 0.2, 23], [-310, 40, 29, 0, 23], [-292, 42, 31, 0, 22]],
    arm: [[0, 9], [0.13, 10.9], [0.3, 9.6], [0.46, 7.3], [0.54, 7.6], [0.64, 9.1], [0.8, 6.8], [0.94, 4.9], [1, 5.3]],
    leg: [[0, 23], [0.15, 23.5], [0.33, 18.6], [0.46, 13], [0.53, 12.5], [0.65, 15.2], [0.79, 11.4], [0.92, 7.2], [1, 7.8]],
  },
  male: {
    rest: { shoulderW: 42, shoulderY: -420, upperArm: 99, foreArm: 80, hipW: 19.5, pivotY: -476, thigh: 186, shin: 160 }, neck: [14.4, 14.2, 19], foot: 1, hand: 1.08,
    torso: [[-458, 16, 12, 1, 9], [-450, 26, 16, 1, 13], [-443, 38, 20, 1, 18], [-434, 46.5, 23, 1, 24], [-418, 49, 26, 1, 29], [-402, 47.5, 26.5, 0.9, 31], [-386, 43.5, 22.5, 0.8, 28], [-368, 38.5, 19, 0.6, 24.5], [-350, 36, 17.5, 0.45, 23.5], [-330, 36.5, 21, 0.2, 24], [-310, 39, 28, 0, 23.5], [-292, 40, 30, 0, 22.5]],
    arm: [[0, 11.6], [0.13, 15.2], [0.3, 13.4], [0.46, 9.6], [0.54, 10], [0.64, 12.6], [0.8, 9], [0.94, 6.1], [1, 6.7]],
    leg: [[0, 24], [0.15, 25], [0.33, 20.5], [0.46, 14.6], [0.53, 14.2], [0.65, 17.6], [0.79, 13], [0.92, 8.4], [1, 9]],
  },
  // about 4.7 heads tall: short limbs, narrow sloped shoulders, a little belly, no waist
  child: {
    rest: { shoulderW: 28.5, shoulderY: -421, upperArm: 76, foreArm: 62, hipW: 17.5, pivotY: -467, thigh: 138, shin: 122 }, neck: [11.8, 11.6, 15], foot: 0.84, hand: 0.86,
    torso: [[-458, 13, 10, 1, 8], [-450, 19, 14, 1, 12], [-443, 26, 17, 1, 16], [-434, 32, 19, 1, 20], [-418, 34, 21, 1, 23], [-402, 33.5, 21, 0.9, 25], [-386, 33.5, 20, 0.8, 27], [-368, 34, 20, 0.6, 28.5], [-350, 34, 21, 0.45, 28.5], [-330, 34.5, 23, 0.2, 27], [-310, 35.5, 25, 0, 24], [-292, 36, 26, 0, 22]],
    arm: [[0, 8.2], [0.13, 9.6], [0.3, 8.9], [0.46, 7.1], [0.54, 7.5], [0.64, 8.7], [0.8, 7], [0.94, 5.3], [1, 5.6]],
    leg: [[0, 19.5], [0.15, 19.4], [0.33, 15.8], [0.46, 12.2], [0.53, 12.4], [0.65, 14.4], [0.79, 11], [0.92, 7.9], [1, 8.3]],
  },
};

/** The active figure; null = the first rig body (characters without spec.figure). Set by applyShape (body.js). */
export const FIG = { now: null, wide: 0, stoop: 0 };

/** Smooth look-up in a [key, ...values] table (Catmull-Rom): curves, not corners, between the rows. */
export function smoothRow(tbl, y) {
  if (y <= tbl[0][0]) return [y, ...tbl[0].slice(1)];
  const n = tbl.length - 1;
  if (y >= tbl[n][0]) return [y, ...tbl[n].slice(1)];
  let i = 1; while (tbl[i][0] < y) i++;
  const a = tbl[Math.max(0, i - 2)], b = tbl[i - 1], c = tbl[i], d = tbl[Math.min(n, i + 1)], h = c[0] - b[0], u = (y - b[0]) / h;
  return b.map((v, j) => {
    if (!j) return y;
    const m1 = ((c[j] - a[j]) / (c[0] - a[0])) * h, m2 = ((d[j] - b[j]) / (d[0] - b[0])) * h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v + (u3 - 2 * u2 + u) * m1 + (3 * u2 - 2 * u3) * c[j] + (u3 - u2) * m2;
  });
}

/** Torso rows of the active figure with the sliders applied. */
export function figureTorso(S) {
  return FIG.now.torso.map(([y, a, b, w, bf]) => {
    const low = clamp((y + 405) / 45), belly = Math.exp(-(((y + 348) / 34) ** 2)), hips = clamp((y + 335) / 25), sh = clamp((-415 - y) / 15) * clamp((y + 460) / 12);
    const bust = Math.exp(-(((y + 405) / 20) ** 2)), grow = lerp(1 + (S.weight - 1) * 0.55, S.weight, low) * (1 + (S.waist - 1) * belly) * (1 + (S.hips - 1) * hips);
    return [y, a * grow * (1 + (S.shoulders - 1) * sh), b * grow, w, (b + (bf - b) * (1 + (S.bust - 1) * bust)) * grow * (1 + (S.waist - 1) * belly * 0.6)];
  });
}
/** Limb radii with the sliders applied. */
export const figureLimb = (S, limb) => FIG.now[limb].map(([t, r]) => [t, r * (1 + (S.weight * (limb === "arm" ? S.arms : lerp(S.thighs, 1, clamp(t * 2))) - 1) * 0.55)]);
